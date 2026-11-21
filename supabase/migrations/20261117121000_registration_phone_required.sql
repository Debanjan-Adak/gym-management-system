-- Phone is now required on registration (user decision; login stays email + password).
-- Body copied from the live function with pg_get_functiondef; the only change is the contact check:
-- a mobile number in the form +91XXXXXXXXXX (the form normalises it) is required. Same signature, so grants stay.
CREATE OR REPLACE FUNCTION public.submit_registration(p_token_hash text, p_full_name text, p_phone text, p_email text, p_form_data jsonb DEFAULT '{}'::jsonb, p_trainer_details jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
    v_invitation public.registration_invitations%ROWTYPE;
    v_request_id UUID;
    v_phone TEXT;
    v_email TEXT;
    v_experience_years INTEGER;
BEGIN

    -- Validate token hash format.

    IF p_token_hash IS NULL
       OR p_token_hash !~ '^[a-f0-9]{64}$' THEN
        RAISE EXCEPTION 'Invalid invitation';
    END IF;


    -- Basic application validation.

    IF p_full_name IS NULL
       OR LENGTH(BTRIM(p_full_name)) = 0 THEN
        RAISE EXCEPTION 'Full name is required';
    END IF;


    IF p_form_data IS NULL
       OR JSONB_TYPEOF(p_form_data) <> 'object' THEN
        RAISE EXCEPTION 'Invalid application data';
    END IF;


    v_phone := NULLIF(BTRIM(p_phone), '');
    v_email := LOWER(NULLIF(BTRIM(p_email), ''));


    -- A 10-digit Indian mobile number is required (stored as +91XXXXXXXXXX).
    IF v_phone IS NULL OR v_phone !~ '^\+91[6-9][0-9]{9}$' THEN
        RAISE EXCEPTION 'A 10-digit mobile number is required';
    END IF;


    -- Lock invitation row to prevent simultaneous redemption.

    SELECT *
    INTO v_invitation
    FROM public.registration_invitations
    WHERE token_hash = p_token_hash
    FOR UPDATE;


    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invitation is invalid, expired or already used';
    END IF;


    IF v_invitation.status <> 'ACTIVE'
       OR v_invitation.expires_at <= NOW() THEN
        RAISE EXCEPTION 'Invitation is invalid, expired or already used';
    END IF;


    -- Match the contact details against the invitation.

    IF v_invitation.intended_phone IS NOT NULL
       AND v_phone IS DISTINCT FROM v_invitation.intended_phone THEN
        RAISE EXCEPTION 'Invitation is invalid, expired or already used';
    END IF;


    IF v_invitation.intended_email IS NOT NULL
       AND v_email IS DISTINCT FROM LOWER(v_invitation.intended_email) THEN
        RAISE EXCEPTION 'Invitation is invalid, expired or already used';
    END IF;


    -- Validate trainer-specific application data.

    IF v_invitation.registration_type = 'TRAINER' THEN

        IF p_trainer_details IS NULL
           OR JSONB_TYPEOF(p_trainer_details) <> 'object' THEN
            RAISE EXCEPTION 'Trainer application details are required';
        END IF;


        IF p_trainer_details ? 'qualifications'
           AND JSONB_TYPEOF(p_trainer_details -> 'qualifications') <> 'array' THEN
            RAISE EXCEPTION 'Qualifications must be an array';
        END IF;


        IF p_trainer_details ? 'specializations'
           AND JSONB_TYPEOF(p_trainer_details -> 'specializations') <> 'array' THEN
            RAISE EXCEPTION 'Specializations must be an array';
        END IF;


        IF NULLIF(p_trainer_details ->> 'experience_years', '') IS NOT NULL THEN

            IF (p_trainer_details ->> 'experience_years') !~ '^[0-9]+$' THEN
                RAISE EXCEPTION 'Invalid experience years';
            END IF;

            v_experience_years :=
                (p_trainer_details ->> 'experience_years')::INTEGER;

        ELSE
            v_experience_years := NULL;
        END IF;

    ELSE

        IF p_trainer_details IS NOT NULL THEN
            RAISE EXCEPTION 'Trainer details supplied for a member application';
        END IF;

    END IF;


    -- Create the application.

    INSERT INTO public.registration_requests (
        invitation_id,
        registration_type,
        full_name,
        phone,
        email,
        form_data
    )
    VALUES (
        v_invitation.id,
        v_invitation.registration_type,
        BTRIM(p_full_name),
        v_phone,
        v_email,
        p_form_data
    )
    RETURNING id INTO v_request_id;


    -- Save trainer-specific information separately.

    IF v_invitation.registration_type = 'TRAINER' THEN

        INSERT INTO public.trainer_application_details (
            request_id,
            experience_years,
            bio,
            qualifications,
            specializations
        )
        VALUES (
            v_request_id,
            v_experience_years,
            NULLIF(BTRIM(p_trainer_details ->> 'bio'), ''),
            COALESCE(
                p_trainer_details -> 'qualifications',
                '[]'::JSONB
            ),
            ARRAY(
                SELECT jsonb_array_elements_text(
                    COALESCE(
                        p_trainer_details -> 'specializations',
                        '[]'::JSONB
                    )
                )
            )
        );

    END IF;


    -- Redeem invitation only after successful application creation.

    UPDATE public.registration_invitations
    SET
        status = 'REDEEMED',
        redeemed_at = NOW()
    WHERE id = v_invitation.id;


    RETURN v_request_id;

END;
$function$;
