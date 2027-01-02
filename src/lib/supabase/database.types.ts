export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ai_generation_logs: {
        Row: {
          completed_at: string | null
          created_at: string
          error_code: string | null
          feature_type: Database["public"]["Enums"]["ai_feature_type"]
          id: string
          input_hash: string | null
          input_tokens: number | null
          model_name: string | null
          output_tokens: number | null
          requested_by: string | null
          status: Database["public"]["Enums"]["ai_job_status"]
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          feature_type: Database["public"]["Enums"]["ai_feature_type"]
          id?: string
          input_hash?: string | null
          input_tokens?: number | null
          model_name?: string | null
          output_tokens?: number | null
          requested_by?: string | null
          status?: Database["public"]["Enums"]["ai_job_status"]
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          feature_type?: Database["public"]["Enums"]["ai_feature_type"]
          id?: string
          input_hash?: string | null
          input_tokens?: number | null
          model_name?: string | null
          output_tokens?: number | null
          requested_by?: string | null
          status?: Database["public"]["Enums"]["ai_job_status"]
        }
        Relationships: []
      }
      ai_reports: {
        Row: {
          created_at: string
          generated_by: string | null
          id: string
          period_end: string | null
          period_start: string | null
          report_data: NonNullable<Json>
          report_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          generated_by?: string | null
          id?: string
          period_end?: string | null
          period_start?: string | null
          report_data: NonNullable<Json>
          report_type: string
        }
        Update: {
          created_at?: string
          generated_by?: string | null
          id?: string
          period_end?: string | null
          period_start?: string | null
          report_data?: NonNullable<Json>
          report_type?: string
        }
        Relationships: []
      }
      arrival_votes: {
        Row: {
          arrival_date: string
          created_at: string
          expected_at: string | null
          id: string
          member_user_id: string
          status: Database["public"]["Enums"]["arrival_vote_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arrival_date: string
          created_at?: string
          expected_at?: string | null
          id?: string
          member_user_id: string
          status?: Database["public"]["Enums"]["arrival_vote_status"]
          updated_at?: string
        }
        Update: {
          arrival_date?: string
          created_at?: string
          expected_at?: string | null
          id?: string
          member_user_id?: string
          status?: Database["public"]["Enums"]["arrival_vote_status"]
          updated_at?: string
        }
        Relationships: []
      }
      attendance_events: {
        Row: {
          device_id: string
          device_member_identifier: string
          device_timestamp: string
          event_id: string
          event_type: Database["public"]["Enums"]["attendance_event_type"]
          id: string
          member_user_id: string | null
          payload_hash: string | null
          processing_status: Database["public"]["Enums"]["attendance_processing_status"]
          received_at: string
          rejection_reason: string | null
          sequence_number: number
        }
        ComputedFields: never
        Insert: {
          device_id: string
          device_member_identifier: string
          device_timestamp: string
          event_id: string
          event_type: Database["public"]["Enums"]["attendance_event_type"]
          id?: string
          member_user_id?: string | null
          payload_hash?: string | null
          processing_status?: Database["public"]["Enums"]["attendance_processing_status"]
          received_at?: string
          rejection_reason?: string | null
          sequence_number: number
        }
        Update: {
          device_id?: string
          device_member_identifier?: string
          device_timestamp?: string
          event_id?: string
          event_type?: Database["public"]["Enums"]["attendance_event_type"]
          id?: string
          member_user_id?: string | null
          payload_hash?: string | null
          processing_status?: Database["public"]["Enums"]["attendance_processing_status"]
          received_at?: string
          rejection_reason?: string | null
          sequence_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "attendance_events_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_sessions: {
        Row: {
          check_in: string
          check_out: string | null
          created_at: string
          entry_event_id: string
          exit_event_id: string | null
          id: string
          manually_closed_by: string | null
          member_user_id: string
          status: Database["public"]["Enums"]["attendance_session_status"]
        }
        ComputedFields: never
        Insert: {
          check_in: string
          check_out?: string | null
          created_at?: string
          entry_event_id: string
          exit_event_id?: string | null
          id?: string
          manually_closed_by?: string | null
          member_user_id: string
          status?: Database["public"]["Enums"]["attendance_session_status"]
        }
        Update: {
          check_in?: string
          check_out?: string | null
          created_at?: string
          entry_event_id?: string
          exit_event_id?: string | null
          id?: string
          manually_closed_by?: string | null
          member_user_id?: string
          status?: Database["public"]["Enums"]["attendance_session_status"]
        }
        Relationships: [
          {
            foreignKeyName: "entry_event_member_fk"
            columns: ["entry_event_id", "member_user_id"]
            isOneToOne: false
            referencedRelation: "attendance_events"
            referencedColumns: ["id", "member_user_id"]
          },
          {
            foreignKeyName: "exit_event_member_fk"
            columns: ["exit_event_id", "member_user_id"]
            isOneToOne: false
            referencedRelation: "attendance_events"
            referencedColumns: ["id", "member_user_id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Relationships: []
      }
      billing_settings: {
        Row: {
          auto_pt_invoices: boolean
          auto_renewal_invoices: boolean
          billing_address: string | null
          business_name: string | null
          gstin: string | null
          id: number
          invoice_footer: string | null
          invoice_header: string | null
          invoice_prefix: string
          next_invoice_number: number
          prices_include_tax: boolean
          renewal_invoice_days_before: number
          tax_label: string
          tax_percent: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_pt_invoices?: boolean
          auto_renewal_invoices?: boolean
          billing_address?: string | null
          business_name?: string | null
          gstin?: string | null
          id?: number
          invoice_footer?: string | null
          invoice_header?: string | null
          invoice_prefix?: string
          next_invoice_number?: number
          prices_include_tax?: boolean
          renewal_invoice_days_before?: number
          tax_label?: string
          tax_percent?: number
          updated_at?: string
        }
        Update: {
          auto_pt_invoices?: boolean
          auto_renewal_invoices?: boolean
          billing_address?: string | null
          business_name?: string | null
          gstin?: string | null
          id?: number
          invoice_footer?: string | null
          invoice_header?: string | null
          invoice_prefix?: string
          next_invoice_number?: number
          prices_include_tax?: boolean
          renewal_invoice_days_before?: number
          tax_label?: string
          tax_percent?: number
          updated_at?: string
        }
        Relationships: []
      }
      body_measurements: {
        Row: {
          bicep_cm: number | null
          chest_cm: number | null
          created_at: string
          id: string
          leg_cm: number | null
          measured_on: string
          member_user_id: string
          mid_abs_cm: number | null
          recorded_by: string
          waist_cm: number | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          bicep_cm?: number | null
          chest_cm?: number | null
          created_at?: string
          id?: string
          leg_cm?: number | null
          measured_on?: string
          member_user_id: string
          mid_abs_cm?: number | null
          recorded_by: string
          waist_cm?: number | null
          weight_kg?: number | null
        }
        Update: {
          bicep_cm?: number | null
          chest_cm?: number | null
          created_at?: string
          id?: string
          leg_cm?: number | null
          measured_on?: string
          member_user_id?: string
          mid_abs_cm?: number | null
          recorded_by?: string
          waist_cm?: number | null
          weight_kg?: number | null
        }
        Relationships: []
      }
      complaint_comments: {
        Row: {
          comment: string
          complaint_id: string
          created_at: string
          created_by: string
          id: string
        }
        ComputedFields: never
        Insert: {
          comment: string
          complaint_id: string
          created_at?: string
          created_by: string
          id?: string
        }
        Update: {
          comment?: string
          complaint_id?: string
          created_at?: string
          created_by?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "complaint_comments_complaint_id_fkey"
            columns: ["complaint_id"]
            isOneToOne: false
            referencedRelation: "complaints"
            referencedColumns: ["id"]
          },
        ]
      }
      complaint_votes: {
        Row: {
          complaint_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          complaint_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          complaint_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "complaint_votes_complaint_id_fkey"
            columns: ["complaint_id"]
            isOneToOne: false
            referencedRelation: "complaints"
            referencedColumns: ["id"]
          },
        ]
      }
      complaints: {
        Row: {
          action_taken: string | null
          action_taken_at: string | null
          action_taken_by: string | null
          assigned_to: string | null
          category: Database["public"]["Enums"]["complaint_category"]
          created_at: string
          created_by: string
          description: string
          id: string
          priority: Database["public"]["Enums"]["complaint_priority"]
          rated_at: string | null
          resolved_at: string | null
          satisfaction_note: string | null
          satisfaction_rating: number | null
          status: Database["public"]["Enums"]["complaint_status"]
          title: string
          updated_at: string
          visibility: Database["public"]["Enums"]["complaint_visibility"]
          vote_count: number
        }
        ComputedFields: never
        Insert: {
          action_taken?: string | null
          action_taken_at?: string | null
          action_taken_by?: string | null
          assigned_to?: string | null
          category: Database["public"]["Enums"]["complaint_category"]
          created_at?: string
          created_by: string
          description: string
          id?: string
          priority?: Database["public"]["Enums"]["complaint_priority"]
          rated_at?: string | null
          resolved_at?: string | null
          satisfaction_note?: string | null
          satisfaction_rating?: number | null
          status?: Database["public"]["Enums"]["complaint_status"]
          title: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["complaint_visibility"]
          vote_count?: number
        }
        Update: {
          action_taken?: string | null
          action_taken_at?: string | null
          action_taken_by?: string | null
          assigned_to?: string | null
          category?: Database["public"]["Enums"]["complaint_category"]
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          priority?: Database["public"]["Enums"]["complaint_priority"]
          rated_at?: string | null
          resolved_at?: string | null
          satisfaction_note?: string | null
          satisfaction_rating?: number | null
          status?: Database["public"]["Enums"]["complaint_status"]
          title?: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["complaint_visibility"]
          vote_count?: number
        }
        Relationships: []
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          id: string
          joined_at: string
          last_read_at: string | null
          left_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          id?: string
          joined_at?: string
          last_read_at?: string | null
          left_at?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          joined_at?: string
          last_read_at?: string | null
          left_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          conversation_type: Database["public"]["Enums"]["conversation_type"]
          created_at: string
          created_by: string
          id: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_type: Database["public"]["Enums"]["conversation_type"]
          created_at?: string
          created_by: string
          id?: string
          title?: string | null
        }
        Update: {
          conversation_type?: Database["public"]["Enums"]["conversation_type"]
          created_at?: string
          created_by?: string
          id?: string
          title?: string | null
        }
        Relationships: []
      }
      device_member_snapshot: {
        Row: {
          device_id: string
          fingerprint_id: number
          name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          device_id: string
          fingerprint_id: number
          name: string
          status: string
        }
        Update: {
          device_id?: string
          fingerprint_id?: number
          name?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_member_snapshot_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      device_settings: {
        Row: {
          allow_multiple_entries: boolean
          enforce_membership_expiry: boolean
          id: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          allow_multiple_entries?: boolean
          enforce_membership_expiry?: boolean
          id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allow_multiple_entries?: boolean
          enforce_membership_expiry?: boolean
          id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      devices: {
        Row: {
          created_at: string
          created_by: string | null
          credential_hash: string
          device_identifier: string
          device_name: string
          id: string
          last_heartbeat_at: string | null
          last_sequence_number: number
          status: Database["public"]["Enums"]["device_status"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          credential_hash: string
          device_identifier: string
          device_name: string
          id?: string
          last_heartbeat_at?: string | null
          last_sequence_number?: number
          status?: Database["public"]["Enums"]["device_status"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          credential_hash?: string
          device_identifier?: string
          device_name?: string
          id?: string
          last_heartbeat_at?: string | null
          last_sequence_number?: number
          status?: Database["public"]["Enums"]["device_status"]
        }
        Relationships: []
      }
      equipment: {
        Row: {
          brand: string | null
          category: string | null
          created_at: string
          created_by: string | null
          id: string
          image_path: string | null
          is_public: boolean
          model: string | null
          name: string
          public_description: string | null
          status: Database["public"]["Enums"]["equipment_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          image_path?: string | null
          is_public?: boolean
          model?: string | null
          name: string
          public_description?: string | null
          status?: Database["public"]["Enums"]["equipment_status"]
          updated_at?: string
        }
        Update: {
          brand?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          image_path?: string | null
          is_public?: boolean
          model?: string | null
          name?: string
          public_description?: string | null
          status?: Database["public"]["Enums"]["equipment_status"]
          updated_at?: string
        }
        Relationships: []
      }
      equipment_costs: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          equipment_id: string
          id: string
          incurred_on: string
          kind: string
          note: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          equipment_id: string
          id?: string
          incurred_on?: string
          kind: string
          note?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          equipment_id?: string
          id?: string
          incurred_on?: string
          kind?: string
          note?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_costs_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_issues: {
        Row: {
          assigned_to: string | null
          created_at: string
          description: string
          equipment_id: string | null
          id: string
          priority: Database["public"]["Enums"]["equipment_issue_priority"]
          repair_cost: number | null
          reported_by: string
          resolution_note: string | null
          resolved_at: string | null
          status: Database["public"]["Enums"]["equipment_issue_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          description: string
          equipment_id?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["equipment_issue_priority"]
          repair_cost?: number | null
          reported_by: string
          resolution_note?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["equipment_issue_status"]
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          description?: string
          equipment_id?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["equipment_issue_priority"]
          repair_cost?: number | null
          reported_by?: string
          resolution_note?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["equipment_issue_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_issues_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_prs: {
        Row: {
          achieved_on: string
          created_at: string
          distance_m: number | null
          duration_seconds: number | null
          exercise_id: string
          goal: number | null
          id: string
          member_user_id: string
          note: string | null
          reps: number | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          achieved_on?: string
          created_at?: string
          distance_m?: number | null
          duration_seconds?: number | null
          exercise_id: string
          goal?: number | null
          id?: string
          member_user_id?: string
          note?: string | null
          reps?: number | null
          weight_kg?: number | null
        }
        Update: {
          achieved_on?: string
          created_at?: string
          distance_m?: number | null
          duration_seconds?: number | null
          exercise_id?: string
          goal?: number | null
          id?: string
          member_user_id?: string
          note?: string | null
          reps?: number | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "exercise_prs_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          created_at: string
          id: string
          muscle_group: string | null
          name: string
          owner_user_id: string | null
          unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          muscle_group?: string | null
          name: string
          owner_user_id?: string | null
          unit?: string
        }
        Update: {
          created_at?: string
          id?: string
          muscle_group?: string | null
          name?: string
          owner_user_id?: string | null
          unit?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          created_by: string | null
          id: string
          incurred_on: string
          note: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          created_at?: string
          created_by?: string | null
          id?: string
          incurred_on?: string
          note?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          incurred_on?: string
          note?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          updated_at?: string
        }
        Relationships: []
      }
      feedback: {
        Row: {
          app_version: string | null
          created_at: string
          details: string
          gym_name: string | null
          gym_ref: string
          id: string
          page: string | null
          place: string
          r2_key: string | null
          role: string | null
          screenshot_key: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          created_at?: string
          details: string
          gym_name?: string | null
          gym_ref: string
          id?: string
          page?: string | null
          place: string
          r2_key?: string | null
          role?: string | null
          screenshot_key?: string | null
          user_id: string
        }
        Update: {
          app_version?: string | null
          created_at?: string
          details?: string
          gym_name?: string | null
          gym_ref?: string
          id?: string
          page?: string | null
          place?: string
          r2_key?: string | null
          role?: string | null
          screenshot_key?: string | null
          user_id?: string
        }
        Relationships: []
      }
      finance_targets: {
        Row: {
          month: string
          revenue_target: number
          set_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          month: string
          revenue_target: number
          set_by?: string | null
          updated_at?: string
        }
        Update: {
          month?: string
          revenue_target?: number
          set_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      fingerprint_enrollment_queue: {
        Row: {
          cancelled_at: string | null
          claimed_at: string | null
          claimed_by_device_id: string | null
          created_at: string
          created_by: string | null
          display_name: string
          enrolled_at: string | null
          fingerprint_id: number | null
          id: string
          invitation_id: string | null
          linked_at: string | null
          member_user_id: string | null
          queued_at: string
          registration_request_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          claimed_at?: string | null
          claimed_by_device_id?: string | null
          created_at?: string
          created_by?: string | null
          display_name: string
          enrolled_at?: string | null
          fingerprint_id?: number | null
          id?: string
          invitation_id?: string | null
          linked_at?: string | null
          member_user_id?: string | null
          queued_at?: string
          registration_request_id?: string | null
          status?: string
        }
        Update: {
          cancelled_at?: string | null
          claimed_at?: string | null
          claimed_by_device_id?: string | null
          created_at?: string
          created_by?: string | null
          display_name?: string
          enrolled_at?: string | null
          fingerprint_id?: number | null
          id?: string
          invitation_id?: string | null
          linked_at?: string | null
          member_user_id?: string | null
          queued_at?: string
          registration_request_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "fingerprint_enrollment_queue_claimed_by_device_id_fkey"
            columns: ["claimed_by_device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fingerprint_enrollment_queue_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: false
            referencedRelation: "registration_invitations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fingerprint_enrollment_queue_registration_request_id_fkey"
            columns: ["registration_request_id"]
            isOneToOne: false
            referencedRelation: "registration_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      fingerprint_reservations: {
        Row: {
          created_at: string
          device_id: string | null
          enrolled_at: string | null
          fingerprint_id: number
          invitation_id: string
          linked_at: string | null
          linked_user_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id?: string | null
          enrolled_at?: string | null
          fingerprint_id: number
          invitation_id: string
          linked_at?: string | null
          linked_user_id?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          device_id?: string | null
          enrolled_at?: string | null
          fingerprint_id?: number
          invitation_id?: string
          linked_at?: string | null
          linked_user_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "fingerprint_reservations_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fingerprint_reservations_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: true
            referencedRelation: "registration_invitations"
            referencedColumns: ["id"]
          },
        ]
      }
      foods: {
        Row: {
          aliases: string[]
          carbs_g: number
          created_at: string
          fat_g: number
          fibre_g: number | null
          id: string
          is_active: boolean
          kcal: number
          name: string
          protein_g: number
          serving_g: number | null
          serving_label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          carbs_g?: number
          created_at?: string
          fat_g?: number
          fibre_g?: number | null
          id?: string
          is_active?: boolean
          kcal: number
          name: string
          protein_g?: number
          serving_g?: number | null
          serving_label?: string | null
          updated_at?: string
        }
        Update: {
          aliases?: string[]
          carbs_g?: number
          created_at?: string
          fat_g?: number
          fibre_g?: number | null
          id?: string
          is_active?: boolean
          kcal?: number
          name?: string
          protein_g?: number
          serving_g?: number | null
          serving_label?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      gym_closures: {
        Row: {
          closed_on: string
          created_at: string
          created_by: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          closed_on: string
          created_at?: string
          created_by?: string
          reason?: string | null
        }
        Update: {
          closed_on?: string
          created_at?: string
          created_by?: string
          reason?: string | null
        }
        Relationships: []
      }
      gym_posts: {
        Row: {
          audience: Database["public"]["Enums"]["post_audience"]
          body: string | null
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          media_path: string | null
          post_type: Database["public"]["Enums"]["gym_post_type"]
          published_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["post_status"]
          title: string
          vote_count: number
        }
        ComputedFields: never
        Insert: {
          audience?: Database["public"]["Enums"]["post_audience"]
          body?: string | null
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          media_path?: string | null
          post_type: Database["public"]["Enums"]["gym_post_type"]
          published_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          title: string
          vote_count?: number
        }
        Update: {
          audience?: Database["public"]["Enums"]["post_audience"]
          body?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          media_path?: string | null
          post_type?: Database["public"]["Enums"]["gym_post_type"]
          published_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          title?: string
          vote_count?: number
        }
        Relationships: []
      }
      gym_public_profile: {
        Row: {
          address: string | null
          city: string | null
          closed_weekdays: number[]
          created_at: string
          description: string | null
          gym_name: string
          id: number
          logo_path: string | null
          postal_code: string | null
          public_email: string | null
          public_phone: string | null
          state: string | null
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          closed_weekdays?: number[]
          created_at?: string
          description?: string | null
          gym_name: string
          id?: number
          logo_path?: string | null
          postal_code?: string | null
          public_email?: string | null
          public_phone?: string | null
          state?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          closed_weekdays?: number[]
          created_at?: string
          description?: string | null
          gym_name?: string
          id?: number
          logo_path?: string | null
          postal_code?: string | null
          public_email?: string | null
          public_phone?: string | null
          state?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Relationships: []
      }
      gym_settings: {
        Row: {
          created_at: string
          currency_code: string
          id: number
          max_capacity: number
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency_code?: string
          id?: number
          max_capacity: number
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency_code?: string
          id?: number
          max_capacity?: number
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      invoice_lines: {
        Row: {
          amount: number
          description: string
          discount_amount: number
          discount_kind: string | null
          discount_value: number
          id: string
          invoice_id: string
          line_kind: string
          period_end: string | null
          period_start: string | null
          plan_id: string | null
          position: number
          quantity: number
          service_plan_id: string | null
          subscription_id: string | null
          trainer_client_id: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          description: string
          discount_amount?: number
          discount_kind?: string | null
          discount_value?: number
          id?: string
          invoice_id: string
          line_kind: string
          period_end?: string | null
          period_start?: string | null
          plan_id?: string | null
          position: number
          quantity?: number
          service_plan_id?: string | null
          subscription_id?: string | null
          trainer_client_id?: string | null
          unit_price: number
        }
        Update: {
          amount?: number
          description?: string
          discount_amount?: number
          discount_kind?: string | null
          discount_value?: number
          id?: string
          invoice_id?: string
          line_kind?: string
          period_end?: string | null
          period_start?: string | null
          plan_id?: string | null
          position?: number
          quantity?: number
          service_plan_id?: string | null
          subscription_id?: string | null
          trainer_client_id?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_service_plan_id_fkey"
            columns: ["service_plan_id"]
            isOneToOne: false
            referencedRelation: "service_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_trainer_client_id_fkey"
            columns: ["trainer_client_id"]
            isOneToOne: false
            referencedRelation: "trainer_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_paid: number
          billing_snapshot: NonNullable<Json>
          created_at: string
          created_by: string | null
          discount_amount: number
          due_on: string
          id: string
          idempotency_key: string
          invoice_number: string
          issued_on: string
          member_user_id: string
          notes: string | null
          prices_include_tax: boolean
          source: string
          status: string
          subtotal: number
          tax_amount: number
          tax_label: string
          tax_percent: number
          taxable_amount: number
          total: number
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          billing_snapshot?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          due_on: string
          id?: string
          idempotency_key: string
          invoice_number: string
          issued_on?: string
          member_user_id: string
          notes?: string | null
          prices_include_tax: boolean
          source?: string
          status?: string
          subtotal?: number
          tax_amount?: number
          tax_label: string
          tax_percent: number
          taxable_amount?: number
          total?: number
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount_paid?: number
          billing_snapshot?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          due_on?: string
          id?: string
          idempotency_key?: string
          invoice_number?: string
          issued_on?: string
          member_user_id?: string
          notes?: string | null
          prices_include_tax?: boolean
          source?: string
          status?: string
          subtotal?: number
          tax_amount?: number
          tax_label?: string
          tax_percent?: number
          taxable_amount?: number
          total?: number
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: []
      }
      member_archive: {
        Row: {
          deleted_at: string
          deleted_by: string | null
          member_user_id: string
          prior_role_status: Database["public"]["Enums"]["user_role_status"]
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          deleted_by?: string | null
          member_user_id: string
          prior_role_status: Database["public"]["Enums"]["user_role_status"]
          reason?: string | null
        }
        Update: {
          deleted_at?: string
          deleted_by?: string | null
          member_user_id?: string
          prior_role_status?: Database["public"]["Enums"]["user_role_status"]
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_archive_member_user_id_fkey"
            columns: ["member_user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      member_device_mappings: {
        Row: {
          created_at: string
          created_by: string | null
          device_id: string
          device_member_identifier: string
          id: string
          is_active: boolean
          member_user_id: string
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          device_id: string
          device_member_identifier: string
          id?: string
          is_active?: boolean
          member_user_id: string
          revoked_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          device_id?: string
          device_member_identifier?: string
          id?: string
          is_active?: boolean
          member_user_id?: string
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_device_mappings_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      member_group_members: {
        Row: {
          added_at: string
          added_by: string | null
          group_id: string
          member_user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by?: string | null
          group_id: string
          member_user_id: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          group_id?: string
          member_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "member_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_group_members_member_user_id_fkey"
            columns: ["member_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      member_groups: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      member_health_profiles: {
        Row: {
          abdomen_cm: number | null
          activity: string
          alcohol: boolean
          allergies: string | null
          blood_pressure: string | null
          bmi: number | null
          body_fat_pct: number | null
          body_water_pct: number | null
          chest_cm: number | null
          consent_at: string
          created_at: string
          diet: string
          diet_other: string | null
          emergency_name: string
          emergency_phone: string
          exercise_restrictions: string | null
          expectations: string | null
          goal_timeline: string | null
          goals: string[]
          height_cm: number
          hip_cm: number | null
          injury_history: string | null
          joining_date: string
          joint_pain: string | null
          left_arm_cm: number | null
          left_calf_cm: number | null
          left_thigh_cm: number | null
          medical_clearance: boolean
          medical_conditions: string[]
          medical_other: string | null
          medication: string | null
          muscle_mass_kg: number | null
          occupation: string
          previous_surgery: string | null
          resting_pulse: number | null
          right_arm_cm: number | null
          right_calf_cm: number | null
          right_thigh_cm: number | null
          shoulder_cm: number | null
          sleep_hours: number
          sleep_quality: string
          smoking: boolean
          sports: string | null
          stress: string
          target_weight_kg: number | null
          test_balance: string | null
          test_cardio: string | null
          test_flexibility: string | null
          test_mobility: string | null
          test_plank: string | null
          test_pushup: string | null
          test_squat: string | null
          trainer_preference: string | null
          training_experience: string | null
          under_medical_supervision: boolean
          updated_at: string
          updated_by: string | null
          user_id: string
          visceral_fat: number | null
          waist_cm: number | null
          water_litres: number
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          abdomen_cm?: number | null
          activity: string
          alcohol: boolean
          allergies?: string | null
          blood_pressure?: string | null
          bmi?: never
          body_fat_pct?: number | null
          body_water_pct?: number | null
          chest_cm?: number | null
          consent_at: string
          created_at?: string
          diet: string
          diet_other?: string | null
          emergency_name: string
          emergency_phone: string
          exercise_restrictions?: string | null
          expectations?: string | null
          goal_timeline?: string | null
          goals: string[]
          height_cm: number
          hip_cm?: number | null
          injury_history?: string | null
          joining_date: string
          joint_pain?: string | null
          left_arm_cm?: number | null
          left_calf_cm?: number | null
          left_thigh_cm?: number | null
          medical_clearance: boolean
          medical_conditions?: string[]
          medical_other?: string | null
          medication?: string | null
          muscle_mass_kg?: number | null
          occupation: string
          previous_surgery?: string | null
          resting_pulse?: number | null
          right_arm_cm?: number | null
          right_calf_cm?: number | null
          right_thigh_cm?: number | null
          shoulder_cm?: number | null
          sleep_hours: number
          sleep_quality: string
          smoking: boolean
          sports?: string | null
          stress: string
          target_weight_kg?: number | null
          test_balance?: string | null
          test_cardio?: string | null
          test_flexibility?: string | null
          test_mobility?: string | null
          test_plank?: string | null
          test_pushup?: string | null
          test_squat?: string | null
          trainer_preference?: string | null
          training_experience?: string | null
          under_medical_supervision: boolean
          updated_at?: string
          updated_by?: string | null
          user_id: string
          visceral_fat?: number | null
          waist_cm?: number | null
          water_litres: number
          weight_kg: number
        }
        Update: {
          abdomen_cm?: number | null
          activity?: string
          alcohol?: boolean
          allergies?: string | null
          blood_pressure?: string | null
          bmi?: never
          body_fat_pct?: number | null
          body_water_pct?: number | null
          chest_cm?: number | null
          consent_at?: string
          created_at?: string
          diet?: string
          diet_other?: string | null
          emergency_name?: string
          emergency_phone?: string
          exercise_restrictions?: string | null
          expectations?: string | null
          goal_timeline?: string | null
          goals?: string[]
          height_cm?: number
          hip_cm?: number | null
          injury_history?: string | null
          joining_date?: string
          joint_pain?: string | null
          left_arm_cm?: number | null
          left_calf_cm?: number | null
          left_thigh_cm?: number | null
          medical_clearance?: boolean
          medical_conditions?: string[]
          medical_other?: string | null
          medication?: string | null
          muscle_mass_kg?: number | null
          occupation?: string
          previous_surgery?: string | null
          resting_pulse?: number | null
          right_arm_cm?: number | null
          right_calf_cm?: number | null
          right_thigh_cm?: number | null
          shoulder_cm?: number | null
          sleep_hours?: number
          sleep_quality?: string
          smoking?: boolean
          sports?: string | null
          stress?: string
          target_weight_kg?: number | null
          test_balance?: string | null
          test_cardio?: string | null
          test_flexibility?: string | null
          test_mobility?: string | null
          test_plank?: string | null
          test_pushup?: string | null
          test_squat?: string | null
          trainer_preference?: string | null
          training_experience?: string | null
          under_medical_supervision?: boolean
          updated_at?: string
          updated_by?: string | null
          user_id?: string
          visceral_fat?: number | null
          waist_cm?: number | null
          water_litres?: number
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "member_health_profiles_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_health_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_plans: {
        Row: {
          carry_over_yoga: boolean
          created_at: string
          created_by: string | null
          description: string | null
          duration_days: number
          free_yoga_classes: number
          id: string
          is_active: boolean
          is_renewal: boolean
          kind: string
          name: string
          price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          carry_over_yoga?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_days: number
          free_yoga_classes?: number
          id?: string
          is_active?: boolean
          is_renewal?: boolean
          kind?: string
          name: string
          price: number
          updated_at?: string
        }
        Update: {
          carry_over_yoga?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_days?: number
          free_yoga_classes?: number
          id?: string
          is_active?: boolean
          is_renewal?: boolean
          kind?: string
          name?: string
          price?: number
          updated_at?: string
        }
        Relationships: []
      }
      message_templates: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          key: string | null
          kind: string
          name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          key?: string | null
          kind?: string
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          key?: string | null
          kind?: string
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      messages: {
        Row: {
          attachment_path: string | null
          body: string | null
          conversation_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          message_type: Database["public"]["Enums"]["message_type"]
          sender_user_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_path?: string | null
          body?: string | null
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          message_type?: Database["public"]["Enums"]["message_type"]
          sender_user_id: string
        }
        Update: {
          attachment_path?: string | null
          body?: string | null
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          message_type?: Database["public"]["Enums"]["message_type"]
          sender_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          data: NonNullable<Json>
          id: string
          notification_type: string
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          notification_type: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          notification_type?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      nutrition_entries: {
        Row: {
          created_at: string
          eaten_on: string
          food_id: string
          grams: number
          id: string
          meal: string
          member_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          eaten_on: string
          food_id: string
          grams: number
          id?: string
          meal: string
          member_user_id?: string
        }
        Update: {
          created_at?: string
          eaten_on?: string
          food_id?: string
          grams?: number
          id?: string
          meal?: string
          member_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_entries_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nutrition_entries_member_user_id_fkey"
            columns: ["member_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      occupancy_history: {
        Row: {
          average_occupancy: number
          bucket_minutes: number
          bucket_start: string
          capacity_snapshot: number
          created_at: string
          minimum_occupancy: number
          peak_occupancy: number
          sample_count: number
        }
        ComputedFields: never
        Insert: {
          average_occupancy: number
          bucket_minutes: number
          bucket_start: string
          capacity_snapshot: number
          created_at?: string
          minimum_occupancy: number
          peak_occupancy: number
          sample_count: number
        }
        Update: {
          average_occupancy?: number
          bucket_minutes?: number
          bucket_start?: string
          capacity_snapshot?: number
          created_at?: string
          minimum_occupancy?: number
          peak_occupancy?: number
          sample_count?: number
        }
        Relationships: []
      }
      occupancy_state: {
        Row: {
          current_occupancy: number
          id: number
          last_event_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          current_occupancy?: number
          id?: number
          last_event_at?: string | null
          updated_at?: string
        }
        Update: {
          current_occupancy?: number
          id?: number
          last_event_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      payment_refunds: {
        Row: {
          amount: number
          created_at: string
          id: string
          idempotency_key: string
          initiated_by: string
          payment_id: string
          reason: string | null
          refund_reference: string | null
          status: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          idempotency_key: string
          initiated_by: string
          payment_id: string
          reason?: string | null
          refund_reference?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          idempotency_key?: string
          initiated_by?: string
          payment_id?: string
          reason?: string | null
          refund_reference?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_refunds_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          currency_code: string
          id: string
          idempotency_key: string
          invoice_id: string | null
          member_user_id: string
          notes: string | null
          paid_at: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          provider_reference: string | null
          recorded_by: string | null
          status: Database["public"]["Enums"]["payment_status"]
          subscription_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency_code?: string
          id?: string
          idempotency_key?: string
          invoice_id?: string | null
          member_user_id: string
          notes?: string | null
          paid_at?: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          provider_reference?: string | null
          recorded_by?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          subscription_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          currency_code?: string
          id?: string
          idempotency_key?: string
          invoice_id?: string | null
          member_user_id?: string
          notes?: string | null
          paid_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          provider_reference?: string | null
          recorded_by?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_invoice_member_fk"
            columns: ["invoice_id", "member_user_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id", "member_user_id"]
          },
          {
            foreignKeyName: "payment_subscription_member_fk"
            columns: ["subscription_id", "member_user_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id", "member_user_id"]
          },
        ]
      }
      post_comments: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          post_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "gym_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_votes: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_votes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "gym_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          address: string | null
          avatar_path: string | null
          card_colour: string | null
          created_at: string
          date_of_birth: string | null
          email: string | null
          full_name: string | null
          gender: string | null
          id: string
          phone: string | null
          share_transformation: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          avatar_path?: string | null
          card_colour?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          full_name?: string | null
          gender?: string | null
          id: string
          phone?: string | null
          share_transformation?: boolean
          updated_at?: string
        }
        Update: {
          address?: string | null
          avatar_path?: string | null
          card_colour?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          full_name?: string | null
          gender?: string | null
          id?: string
          phone?: string | null
          share_transformation?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      recurring_expenses: {
        Row: {
          active: boolean
          amount: number
          category: string
          created_at: string
          created_by: string | null
          every: string
          expense_ids: string[]
          id: string
          next_on: string
          note: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          start_on: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount: number
          category: string
          created_at?: string
          created_by?: string | null
          every?: string
          expense_ids?: string[]
          id?: string
          next_on: string
          note?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          start_on: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          amount?: number
          category?: string
          created_at?: string
          created_by?: string | null
          every?: string
          expense_ids?: string[]
          id?: string
          next_on?: string
          note?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          start_on?: string
          updated_at?: string
        }
        Relationships: []
      }
      registration_invitations: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string
          id: string
          intended_email: string | null
          intended_name: string
          intended_phone: string | null
          redeemed_at: string | null
          registration_type: Database["public"]["Enums"]["registration_type"]
          revoked_at: string | null
          revoked_by: string | null
          status: Database["public"]["Enums"]["invitation_status"]
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expires_at: string
          id?: string
          intended_email?: string | null
          intended_name: string
          intended_phone?: string | null
          redeemed_at?: string | null
          registration_type: Database["public"]["Enums"]["registration_type"]
          revoked_at?: string | null
          revoked_by?: string | null
          status?: Database["public"]["Enums"]["invitation_status"]
          token_hash: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          intended_email?: string | null
          intended_name?: string
          intended_phone?: string | null
          redeemed_at?: string | null
          registration_type?: Database["public"]["Enums"]["registration_type"]
          revoked_at?: string | null
          revoked_by?: string | null
          status?: Database["public"]["Enums"]["invitation_status"]
          token_hash?: string
        }
        Relationships: []
      }
      registration_payments: {
        Row: {
          payment_method: Database["public"]["Enums"]["payment_method"]
          plan_id: string
          recorded_at: string
          recorded_by: string
          reference: string | null
          request_id: string
          subscription_id: string | null
        }
        ComputedFields: never
        Insert: {
          payment_method: Database["public"]["Enums"]["payment_method"]
          plan_id: string
          recorded_at?: string
          recorded_by: string
          reference?: string | null
          request_id: string
          subscription_id?: string | null
        }
        Update: {
          payment_method?: Database["public"]["Enums"]["payment_method"]
          plan_id?: string
          recorded_at?: string
          recorded_by?: string
          reference?: string | null
          request_id?: string
          subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registration_payments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registration_payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registration_payments_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "registration_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registration_payments_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      registration_requests: {
        Row: {
          auth_user_id: string | null
          created_at: string
          email: string | null
          form_data: NonNullable<Json>
          full_name: string
          id: string
          invitation_id: string
          phone: string | null
          photo_path: string | null
          provisioning_status: Database["public"]["Enums"]["provisioning_status"]
          registration_type: Database["public"]["Enums"]["registration_type"]
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["registration_status"]
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          form_data?: NonNullable<Json>
          full_name: string
          id?: string
          invitation_id: string
          phone?: string | null
          photo_path?: string | null
          provisioning_status?: Database["public"]["Enums"]["provisioning_status"]
          registration_type: Database["public"]["Enums"]["registration_type"]
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["registration_status"]
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          form_data?: NonNullable<Json>
          full_name?: string
          id?: string
          invitation_id?: string
          phone?: string | null
          photo_path?: string | null
          provisioning_status?: Database["public"]["Enums"]["provisioning_status"]
          registration_type?: Database["public"]["Enums"]["registration_type"]
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["registration_status"]
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "registration_requests_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: true
            referencedRelation: "registration_invitations"
            referencedColumns: ["id"]
          },
        ]
      }
      service_plans: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          duration_days: number | null
          id: string
          is_active: boolean
          kind: string
          name: string
          price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_days?: number | null
          id?: string
          is_active?: boolean
          kind: string
          name: string
          price: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_days?: number | null
          id?: string
          is_active?: boolean
          kind?: string
          name?: string
          price?: number
          updated_at?: string
        }
        Relationships: []
      }
      staff_day_overrides: {
        Row: {
          check_in: string | null
          check_out: string | null
          kind: string
          note: string | null
          set_at: string
          set_by: string | null
          user_id: string
          work_date: string
        }
        ComputedFields: never
        Insert: {
          check_in?: string | null
          check_out?: string | null
          kind: string
          note?: string | null
          set_at?: string
          set_by?: string | null
          user_id: string
          work_date: string
        }
        Update: {
          check_in?: string | null
          check_out?: string | null
          kind?: string
          note?: string | null
          set_at?: string
          set_by?: string | null
          user_id?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_day_overrides_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_day_overrides_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_pay_settings: {
        Row: {
          absent_mode: string
          count_absent: boolean
          count_early: boolean
          count_late: boolean
          count_short: boolean
          counting_from: string
          cut_mode: string
          cut_percent: number
          flat_after_count: number
          grace_minutes: number
          monthly_salary: number
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          absent_mode?: string
          count_absent?: boolean
          count_early?: boolean
          count_late?: boolean
          count_short?: boolean
          counting_from?: string
          cut_mode?: string
          cut_percent?: number
          flat_after_count?: number
          grace_minutes?: number
          monthly_salary?: number
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          absent_mode?: string
          count_absent?: boolean
          count_early?: boolean
          count_late?: boolean
          count_short?: boolean
          counting_from?: string
          cut_mode?: string
          cut_percent?: number
          flat_after_count?: number
          grace_minutes?: number
          monthly_salary?: number
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_pay_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_pay_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_salary_payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          expense_id: string
          id: string
          month: string
          note: string | null
          paid_on: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          expense_id: string
          id?: string
          month: string
          note?: string | null
          paid_on: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          expense_id?: string
          id?: string
          month?: string
          note?: string | null
          paid_on?: string
          payment_method?: Database["public"]["Enums"]["payment_method"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_salary_payments_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_shifts: {
        Row: {
          end_time: string
          required_minutes: number
          start_time: string
          user_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          end_time: string
          required_minutes: number
          start_time: string
          user_id: string
          weekday: number
        }
        Update: {
          end_time?: string
          required_minutes?: number
          start_time?: string
          user_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "staff_shifts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_freeze_history: {
        Row: {
          created_at: string
          frozen_by: string
          frozen_from: string
          id: string
          reason: string | null
          scheduled_resume_on: string
          subscription_id: string
          unfrozen_at: string | null
          unfrozen_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          frozen_by: string
          frozen_from: string
          id?: string
          reason?: string | null
          scheduled_resume_on: string
          subscription_id: string
          unfrozen_at?: string | null
          unfrozen_by?: string | null
        }
        Update: {
          created_at?: string
          frozen_by?: string
          frozen_from?: string
          id?: string
          reason?: string | null
          scheduled_resume_on?: string
          subscription_id?: string
          unfrozen_at?: string | null
          unfrozen_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_freeze_history_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_freezes: {
        Row: {
          created_at: string
          created_by: string | null
          days_frozen: number | null
          frozen_on: string
          id: string
          reason: string | null
          resumed_on: string | null
          scheduled_resume_on: string
          subscription_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          days_frozen?: number | null
          frozen_on: string
          id?: string
          reason?: string | null
          resumed_on?: string | null
          scheduled_resume_on: string
          subscription_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          days_frozen?: number | null
          frozen_on?: string
          id?: string
          reason?: string | null
          resumed_on?: string | null
          scheduled_resume_on?: string
          subscription_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_freezes_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          carry_over_yoga: boolean
          created_at: string
          created_by: string | null
          discount_amount: number
          duration_days_snapshot: number
          end_date: string
          final_amount: number | null
          id: string
          member_user_id: string
          notes: string | null
          plan_id: string
          plan_kind: string
          plan_name_snapshot: string
          price_at_purchase: number
          start_date: string
          status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
          yoga_classes_left: number
        }
        ComputedFields: never
        Insert: {
          carry_over_yoga?: boolean
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          duration_days_snapshot: number
          end_date: string
          final_amount?: never
          id?: string
          member_user_id: string
          notes?: string | null
          plan_id: string
          plan_kind?: string
          plan_name_snapshot: string
          price_at_purchase: number
          start_date: string
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
          yoga_classes_left?: number
        }
        Update: {
          carry_over_yoga?: boolean
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          duration_days_snapshot?: number
          end_date?: string
          final_amount?: never
          id?: string
          member_user_id?: string
          notes?: string | null
          plan_id?: string
          plan_kind?: string
          plan_name_snapshot?: string
          price_at_purchase?: number
          start_date?: string
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
          yoga_classes_left?: number
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      trainer_application_details: {
        Row: {
          bio: string | null
          created_at: string
          experience_years: number | null
          qualifications: NonNullable<Json>
          request_id: string
          specializations: string[]
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          experience_years?: number | null
          qualifications?: NonNullable<Json>
          request_id: string
          specializations?: string[]
        }
        Update: {
          bio?: string | null
          created_at?: string
          experience_years?: number | null
          qualifications?: NonNullable<Json>
          request_id?: string
          specializations?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "trainer_application_details_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "registration_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      trainer_certificates: {
        Row: {
          certificate_title: string
          certificate_type: Database["public"]["Enums"]["certificate_type"]
          created_at: string
          credential_number: string | null
          expires_on: string | null
          file_name: string | null
          file_size_bytes: number | null
          id: string
          issued_on: string | null
          issuing_organization: string | null
          mime_type: string | null
          review_notes: string | null
          review_status: Database["public"]["Enums"]["certificate_review_status"]
          reviewed_at: string | null
          reviewed_by: string | null
          storage_path: string
          trainer_user_id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          certificate_title: string
          certificate_type: Database["public"]["Enums"]["certificate_type"]
          created_at?: string
          credential_number?: string | null
          expires_on?: string | null
          file_name?: string | null
          file_size_bytes?: number | null
          id?: string
          issued_on?: string | null
          issuing_organization?: string | null
          mime_type?: string | null
          review_notes?: string | null
          review_status?: Database["public"]["Enums"]["certificate_review_status"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          storage_path: string
          trainer_user_id: string
          uploaded_by?: string
        }
        Update: {
          certificate_title?: string
          certificate_type?: Database["public"]["Enums"]["certificate_type"]
          created_at?: string
          credential_number?: string | null
          expires_on?: string | null
          file_name?: string | null
          file_size_bytes?: number | null
          id?: string
          issued_on?: string | null
          issuing_organization?: string | null
          mime_type?: string | null
          review_notes?: string | null
          review_status?: Database["public"]["Enums"]["certificate_review_status"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          storage_path?: string
          trainer_user_id?: string
          uploaded_by?: string
        }
        Relationships: []
      }
      trainer_clients: {
        Row: {
          assigned_by: string
          created_at: string
          ended_on: string | null
          id: string
          member_user_id: string
          monthly_fee: number
          started_on: string
          status: Database["public"]["Enums"]["trainer_assignment_status"]
          trainer_user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string
          created_at?: string
          ended_on?: string | null
          id?: string
          member_user_id: string
          monthly_fee?: number
          started_on?: string
          status?: Database["public"]["Enums"]["trainer_assignment_status"]
          trainer_user_id: string
        }
        Update: {
          assigned_by?: string
          created_at?: string
          ended_on?: string | null
          id?: string
          member_user_id?: string
          monthly_fee?: number
          started_on?: string
          status?: Database["public"]["Enums"]["trainer_assignment_status"]
          trainer_user_id?: string
        }
        Relationships: []
      }
      trainer_profiles: {
        Row: {
          bio: string | null
          created_at: string
          display_name: string | null
          experience_years: number | null
          is_public: boolean
          public_avatar_path: string | null
          public_id: string
          specializations: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          display_name?: string | null
          experience_years?: number | null
          is_public?: boolean
          public_avatar_path?: string | null
          public_id?: string
          specializations?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          bio?: string | null
          created_at?: string
          display_name?: string | null
          experience_years?: number | null
          is_public?: boolean
          public_avatar_path?: string | null
          public_id?: string
          specializations?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      trainer_public_directory: {
        Row: {
          bio: string | null
          display_name: string
          experience_years: number | null
          public_avatar_path: string | null
          public_id: string
          specializations: string[]
          updated_at: string
          verified_qualifications: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          display_name: string
          experience_years?: number | null
          public_avatar_path?: string | null
          public_id: string
          specializations?: string[]
          updated_at?: string
          verified_qualifications?: NonNullable<Json>
        }
        Update: {
          bio?: string | null
          display_name?: string
          experience_years?: number | null
          public_avatar_path?: string | null
          public_id?: string
          specializations?: string[]
          updated_at?: string
          verified_qualifications?: NonNullable<Json>
        }
        Relationships: []
      }
      trainer_settings: {
        Row: {
          owner_margin_percent: number
          trainer_user_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          owner_margin_percent?: number
          trainer_user_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          owner_margin_percent?: number
          trainer_user_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      trainer_targets: {
        Row: {
          created_at: string
          created_by: string
          id: string
          notes: string | null
          period_end: string
          period_start: string
          target_type: Database["public"]["Enums"]["trainer_target_type"]
          target_value: number
          trainer_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          notes?: string | null
          period_end: string
          period_start: string
          target_type: Database["public"]["Enums"]["trainer_target_type"]
          target_value: number
          trainer_user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          notes?: string | null
          period_end?: string
          period_start?: string
          target_type?: Database["public"]["Enums"]["trainer_target_type"]
          target_value?: number
          trainer_user_id?: string
        }
        Relationships: []
      }
      training_appointments: {
        Row: {
          created_at: string
          created_by: string
          ends_at: string
          id: string
          member_user_id: string
          starts_at: string
          status: Database["public"]["Enums"]["appointment_status"]
          trainer_client_id: string
          trainer_notes: string | null
          trainer_user_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          ends_at: string
          id?: string
          member_user_id: string
          starts_at: string
          status?: Database["public"]["Enums"]["appointment_status"]
          trainer_client_id: string
          trainer_notes?: string | null
          trainer_user_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          ends_at?: string
          id?: string
          member_user_id?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["appointment_status"]
          trainer_client_id?: string
          trainer_notes?: string | null
          trainer_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_assignment_fk"
            columns: ["trainer_client_id", "trainer_user_id", "member_user_id"]
            isOneToOne: false
            referencedRelation: "trainer_clients"
            referencedColumns: ["id", "trainer_user_id", "member_user_id"]
          },
        ]
      }
      user_devices: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          last_seen_at: string
          platform: Database["public"]["Enums"]["user_device_platform"]
          push_token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          last_seen_at?: string
          platform: Database["public"]["Enums"]["user_device_platform"]
          push_token: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          last_seen_at?: string
          platform?: Database["public"]["Enums"]["user_device_platform"]
          push_token?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          status: Database["public"]["Enums"]["user_role_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["user_role_status"]
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["user_role_status"]
          user_id?: string
        }
        Relationships: []
      }
      workout_confirmations: {
        Row: {
          id: string
          member_comment: string | null
          member_user_id: string
          responded_at: string
          response: Database["public"]["Enums"]["workout_response"]
          workout_session_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          member_comment?: string | null
          member_user_id: string
          responded_at?: string
          response: Database["public"]["Enums"]["workout_response"]
          workout_session_id: string
        }
        Update: {
          id?: string
          member_comment?: string | null
          member_user_id?: string
          responded_at?: string
          response?: Database["public"]["Enums"]["workout_response"]
          workout_session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_confirmation_member_fk"
            columns: ["workout_session_id", "member_user_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id", "member_user_id"]
          },
        ]
      }
      workout_exercises: {
        Row: {
          created_at: string
          distance_meters: number | null
          duration_seconds: number | null
          exercise_name: string
          exercise_order: number
          id: string
          notes: string | null
          reps: string | null
          sets: number | null
          weight_kg: number | null
          workout_session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          distance_meters?: number | null
          duration_seconds?: number | null
          exercise_name: string
          exercise_order: number
          id?: string
          notes?: string | null
          reps?: string | null
          sets?: number | null
          weight_kg?: number | null
          workout_session_id: string
        }
        Update: {
          created_at?: string
          distance_meters?: number | null
          duration_seconds?: number | null
          exercise_name?: string
          exercise_order?: number
          id?: string
          notes?: string | null
          reps?: string | null
          sets?: number | null
          weight_kg?: number | null
          workout_session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_exercises_workout_session_id_fkey"
            columns: ["workout_session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_plans: {
        Row: {
          created_at: string
          created_by: string
          goal: string | null
          id: string
          member_user_id: string
          plan_data: NonNullable<Json>
          plan_type: Database["public"]["Enums"]["workout_plan_type"]
          status: Database["public"]["Enums"]["workout_plan_status"]
          title: string
          trainer_user_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          goal?: string | null
          id?: string
          member_user_id: string
          plan_data: NonNullable<Json>
          plan_type: Database["public"]["Enums"]["workout_plan_type"]
          status?: Database["public"]["Enums"]["workout_plan_status"]
          title: string
          trainer_user_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          goal?: string | null
          id?: string
          member_user_id?: string
          plan_data?: NonNullable<Json>
          plan_type?: Database["public"]["Enums"]["workout_plan_type"]
          status?: Database["public"]["Enums"]["workout_plan_status"]
          title?: string
          trainer_user_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      workout_sessions: {
        Row: {
          created_at: string
          id: string
          member_user_id: string | null
          session_date: string
          status: Database["public"]["Enums"]["workout_session_status"]
          submitted_at: string | null
          title: string
          trainer_client_id: string | null
          trainer_notes: string | null
          trainer_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          member_user_id?: string | null
          session_date?: string
          status?: Database["public"]["Enums"]["workout_session_status"]
          submitted_at?: string | null
          title: string
          trainer_client_id?: string | null
          trainer_notes?: string | null
          trainer_user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          member_user_id?: string | null
          session_date?: string
          status?: Database["public"]["Enums"]["workout_session_status"]
          submitted_at?: string | null
          title?: string
          trainer_client_id?: string | null
          trainer_notes?: string | null
          trainer_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_session_assignment_fk"
            columns: ["trainer_client_id", "trainer_user_id", "member_user_id"]
            isOneToOne: false
            referencedRelation: "trainer_clients"
            referencedColumns: ["id", "trainer_user_id", "member_user_id"]
          },
        ]
      }
      yoga_agendas: {
        Row: {
          agenda: string
          class_date: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          agenda: string
          class_date: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          agenda?: string
          class_date?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      yoga_class_events: {
        Row: {
          created_at: string
          created_by: string | null
          delta: number
          id: string
          member_user_id: string
          note: string | null
          reason: string
          subscription_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          delta: number
          id?: string
          member_user_id: string
          note?: string | null
          reason: string
          subscription_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          delta?: number
          id?: string
          member_user_id?: string
          note?: string | null
          reason?: string
          subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "yoga_class_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "yoga_class_events_member_user_id_fkey"
            columns: ["member_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "yoga_class_events_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      trainer_directory: {
        Row: {
          bio: string | null
          display_name: string | null
          experience_years: number | null
          public_avatar_path: string | null
          public_id: string | null
          specializations: string[] | null
          verified_qualifications: Json | null
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          display_name?: string | null
          experience_years?: number | null
          public_avatar_path?: string | null
          public_id?: string | null
          specializations?: string[] | null
          verified_qualifications?: never
        }
        Update: {
          bio?: string | null
          display_name?: string | null
          experience_years?: number | null
          public_avatar_path?: string | null
          public_id?: string | null
          specializations?: string[] | null
          verified_qualifications?: never
        }
        Relationships: []
      }
    }
    Functions: {
      add_equipment_cost: {
        Args: {
          p_amount: number
          p_equipment_id: string
          p_incurred_on?: string
          p_kind: string
          p_method?: Database["public"]["Enums"]["payment_method"]
          p_note?: string
        }
        Returns: string
      }
      add_expense: {
        Args: {
          p_amount: number
          p_category: string
          p_incurred_on?: string
          p_method?: Database["public"]["Enums"]["payment_method"]
          p_note?: string
        }
        Returns: string
      }
      add_feedback: {
        Args: {
          p_app_version: string
          p_details: string
          p_gym_ref: string
          p_page: string
          p_place: string
          p_role: string
          p_user: string
        }
        Returns: string
      }
      add_post_comment: {
        Args: { p_body: string; p_post_id: string }
        Returns: string
      }
      add_recurring_expense: {
        Args: {
          p_amount: number
          p_category: string
          p_every?: string
          p_incurred_on?: string
          p_method?: Database["public"]["Enums"]["payment_method"]
          p_note?: string
        }
        Returns: string
      }
      archive_member: {
        Args: { p_member: string; p_reason?: string }
        Returns: undefined
      }
      attendance_event_log: {
        Args: { p_limit?: number }
        Returns: {
          device_member_identifier: string
          device_name: string
          device_timestamp: string
          event_type: Database["public"]["Enums"]["attendance_event_type"]
          id: string
          member_email: string
          member_name: string
          processing_status: Database["public"]["Enums"]["attendance_processing_status"]
          received_at: string
          rejection_reason: string
        }[]
      }
      attendance_event_log_range: {
        Args: {
          p_from: string
          p_limit?: number
          p_offset?: number
          p_to: string
        }
        Returns: {
          device_member_identifier: string
          device_name: string
          device_timestamp: string
          event_type: Database["public"]["Enums"]["attendance_event_type"]
          id: string
          member_email: string
          member_name: string
          processing_status: Database["public"]["Enums"]["attendance_processing_status"]
          received_at: string
          rejection_reason: string
        }[]
      }
      cancel_enrollment_entry: {
        Args: { p_entry_id: string }
        Returns: undefined
      }
      cancel_subscription: {
        Args: { p_reason: string; p_subscription_id: string }
        Returns: undefined
      }
      claim_next_enrollment: {
        Args: { p_credential_hash: string; p_device_identifier: string }
        Returns: Json
      }
      close_stale_sessions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      complaint_satisfaction_note: {
        Args: { p_complaint_id: string }
        Returns: string
      }
      complete_workout: { Args: { p_session: string }; Returns: undefined }
      confirm_fingerprint_enrollment: {
        Args: {
          p_credential_hash: string
          p_device_identifier: string
          p_fingerprint_id: number
        }
        Returns: Json
      }
      create_invoice: {
        Args: {
          p_due_on: string
          p_idempotency: string
          p_lines: Json
          p_member_id: string
          p_notes: string
          p_payment?: Json
        }
        Returns: string
      }
      create_open_invitation: {
        Args: {
          p_minutes?: number
          p_type: Database["public"]["Enums"]["registration_type"]
        }
        Returns: Json
      }
      create_post: {
        Args: {
          p_audience: Database["public"]["Enums"]["post_audience"]
          p_body?: string
          p_expires_at?: string
          p_post_type: Database["public"]["Enums"]["gym_post_type"]
          p_title: string
        }
        Returns: string
      }
      delete_complaint: { Args: { p_complaint_id: string }; Returns: undefined }
      delete_equipment_cost: { Args: { p_cost_id: string }; Returns: undefined }
      delete_expense: { Args: { p_expense_id: string }; Returns: undefined }
      delete_post: { Args: { p_post_id: string }; Returns: undefined }
      delete_post_comment: {
        Args: { p_comment_id: string }
        Returns: undefined
      }
      device_changes: {
        Args: { p_credential_hash: string; p_device_identifier: string }
        Returns: Json
      }
      device_heartbeat: {
        Args: { p_credential_hash: string; p_device_identifier: string }
        Returns: Json
      }
      device_member_list: {
        Args: { p_credential_hash: string; p_device_identifier: string }
        Returns: Json
      }
      enqueue_member_for_fingerprint: {
        Args: { p_user_id: string }
        Returns: string
      }
      expected_arrivals: {
        Args: Record<PropertyKey, never>
        Returns: {
          hour_start: string
          planned_count: number
        }[]
      }
      freeze_subscription: {
        Args: {
          p_reason: string
          p_resume_on: string
          p_subscription_id: string
        }
        Returns: undefined
      }
      get_device_settings: { Args: Record<PropertyKey, never>; Returns: Json }
      get_multiple_entries: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      gym_capacity: { Args: Record<PropertyKey, never>; Returns: number }
      initiate_refund: {
        Args: {
          p_amount: number
          p_idempotency: string
          p_payment_id: string
          p_reason: string
        }
        Returns: string
      }
      link_fingerprint_now: {
        Args: { p_invitation_id: string }
        Returns: boolean
      }
      list_device_mappings: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          device_id: string
          device_member_identifier: string
          device_name: string
          id: string
          is_active: boolean
          member_email: string
          member_name: string
          member_user_id: string
        }[]
      }
      list_devices: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          device_identifier: string
          device_name: string
          id: string
          last_heartbeat_at: string
          last_sequence_number: number
          status: Database["public"]["Enums"]["device_status"]
        }[]
      }
      list_enrollment_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          claimed_at: string
          device_name: string
          display_name: string
          enrolled_at: string
          fingerprint_id: number
          id: string
          member_user_id: string
          queue_position: number
          queued_at: string
          status: string
        }[]
      }
      list_fingerprint_reservations: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          enrolled_at: string
          fingerprint_id: number
          intended_name: string
          invitation_id: string
          linked_at: string
          status: string
        }[]
      }
      list_post_comments: {
        Args: { p_post_ids: string[] }
        Returns: {
          author_label: string
          body: string
          created_at: string
          id: string
          mine: boolean
          post_id: string
        }[]
      }
      list_posts: {
        Args: { p_limit?: number }
        Returns: {
          audience: Database["public"]["Enums"]["post_audience"]
          author_label: string
          body: string
          expires_at: string
          i_voted: boolean
          id: string
          post_type: Database["public"]["Enums"]["gym_post_type"]
          published_at: string
          title: string
          vote_count: number
        }[]
      }
      list_registration_fingerprints: {
        Args: Record<PropertyKey, never>
        Returns: {
          fingerprint_id: number
          registration_request_id: string
          state: string
        }[]
      }
      log_measurement: {
        Args: {
          p_bicep_cm?: number
          p_chest_cm?: number
          p_leg_cm?: number
          p_member_id?: string
          p_mid_abs_cm?: number
          p_waist_cm?: number
          p_weight_kg?: number
        }
        Returns: string
      }
      mark_chat_read: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      member_arrivals: {
        Args: { p_from: string; p_to: string }
        Returns: {
          came: number
          hour: number
          weekday: number
          went: number
        }[]
      }
      member_leaderboard: {
        Args: { p_board: string; p_limit?: number }
        Returns: {
          display_name: string
          is_me: boolean
          previous_rank: number
          rank: number
          value: number
        }[]
      }
      member_streak_leaderboard: {
        Args: { p_limit?: number }
        Returns: {
          display_name: string
          is_me: boolean
          rank: number
          streak_days: number
        }[]
      }
      member_timings: {
        Args: { p_from: string; p_to: string }
        Returns: {
          avatar_path: string
          full_name: string
          member_user_id: string
          usual_in: number
          usual_out: number
          usual_stay: number
          visits: number
        }[]
      }
      moderate_post: {
        Args: { p_action: string; p_post_id: string }
        Returns: undefined
      }
      move_enrollment_entry: {
        Args: { p_entry_id: string; p_position: number }
        Returns: undefined
      }
      my_chats: {
        Args: Record<PropertyKey, never>
        Returns: {
          can_send: boolean
          conversation_id: string
          last_at: string
          last_body: string
          other_name: string
          other_user_id: string
          unread_count: number
        }[]
      }
      my_member_card: {
        Args: Record<PropertyKey, never>
        Returns: {
          end_date: string
          full_name: string
          gym_name: string
          member_no: string
          plan_name: string
          subscription_status: Database["public"]["Enums"]["subscription_status"]
        }[]
      }
      my_password_is_temporary: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      my_pay_slip: {
        Args: { p_month: string }
        Returns: {
          absent_cut: number
          absent_days: number
          bad_day_cut: number
          bad_days: number
          cut_mode: string
          cut_percent: number
          day_pay: number
          days_present: number
          early_days: number
          excused_days: number
          flat_after_count: number
          has_settings: boolean
          late_days: number
          monthly_salary: number
          net_pay: number
          short_days: number
          total_cut: number
          user_id: string
          working_days: number
        }[]
      }
      my_posts: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          post_type: Database["public"]["Enums"]["gym_post_type"]
          status: Database["public"]["Enums"]["post_status"]
          title: string
        }[]
      }
      my_staff_days: {
        Args: { p_from: string; p_to: string }
        Returns: {
          bad_day: boolean
          early_minutes: number
          first_in: string
          is_early: boolean
          is_late: boolean
          is_short: boolean
          last_out: string
          late_minutes: number
          override_kind: string
          override_note: string
          required_minutes: number
          scheduled: boolean
          shift_end: string
          shift_start: string
          short_minutes: number
          state: string
          user_id: string
          work_date: string
          worked_minutes: number
        }[]
      }
      my_trainer: {
        Args: Record<PropertyKey, never>
        Returns: {
          bio: string
          display_name: string
          experience_years: number
          public_avatar_path: string
          specializations: string[]
        }[]
      }
      next_fingerprint_enrollment: {
        Args: { p_credential_hash: string; p_device_identifier: string }
        Returns: Json
      }
      note_staff_password_reset: {
        Args: { p_actor: string; p_role: string; p_target: string }
        Returns: undefined
      }
      old_password_hint: {
        Args: { p_email: string; p_password: string }
        Returns: string
      }
      open_trainer_chat: { Args: { p_other: string }; Returns: string }
      owner_activity_log: {
        Args: { p_actor?: string; p_before?: string; p_limit?: number }
        Returns: {
          action: string
          actor_id: string
          actor_name: string
          actor_role: string
          created_at: string
          entity_type: string
          id: string
          metadata: Json
          target_name: string
        }[]
      }
      owner_admissions: {
        Args: { p_grain: string; p_periods?: number }
        Returns: {
          approved: number
          bucket: string
          first_memberships: number
          registrations: number
        }[]
      }
      owner_attendance_daily: {
        Args: { p_from: string; p_to: string }
        Returns: {
          day: string
          members_visited: number
          visits: number
        }[]
      }
      owner_daily_snapshot: {
        Args: { p_date?: string }
        Returns: {
          collected: number
          day: string
          expenses: number
          members_visited: number
          new_memberships: number
          payments: number
          refunds: number
          visits: number
        }[]
      }
      owner_expense_list: {
        Args: { p_from: string; p_to: string }
        Returns: {
          amount: number
          category: string
          equipment_id: string
          equipment_name: string
          id: string
          incurred_on: string
          note: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          source: string
        }[]
      }
      owner_export_chat_logs: {
        Args: { p_from: string; p_to: string }
        Returns: {
          body: string
          conversation_id: string
          message_type: Database["public"]["Enums"]["message_type"]
          recipient_name: string
          sender_name: string
          sender_role: string
          sent_at: string
        }[]
      }
      owner_finance_monthly: {
        Args: { p_months?: number }
        Returns: {
          collected: number
          expenses: number
          month: string
          net: number
          refunds: number
          target: number
        }[]
      }
      owner_finance_summary: {
        Args: { p_from: string; p_to: string }
        Returns: {
          collected: number
          equipment_expenses: number
          net: number
          other_expenses: number
          payments: number
          refunds: number
        }[]
      }
      owner_gym_avg_visit: {
        Args: { p_days?: number }
        Returns: {
          avg_minutes: number
          sessions: number
          visits_per_day: number
        }[]
      }
      owner_membership_movement: {
        Args: { p_grain: string; p_periods?: number }
        Returns: {
          bucket: string
          churn_rate: number
          churned: number
          ended: number
          new_members: number
          renewals: number
        }[]
      }
      owner_pay_salary: {
        Args: {
          p_amount: number
          p_method: Database["public"]["Enums"]["payment_method"]
          p_month: string
          p_note?: string
          p_paid_on: string
          p_user: string
        }
        Returns: string
      }
      owner_retention: {
        Args: { p_months?: number }
        Returns: {
          active_end: number
          active_start: number
          month: string
          retained: number
          retention_rate: number
        }[]
      }
      owner_revenue_series: {
        Args: { p_grain: string; p_periods?: number }
        Returns: {
          bucket: string
          payments: number
          repair_cost: number
          revenue: number
        }[]
      }
      owner_set_member_gender: {
        Args: { p_gender: string; p_user: string }
        Returns: undefined
      }
      owner_set_staff_photo: {
        Args: { p_avatar_path: string; p_user: string }
        Returns: undefined
      }
      owner_set_staff_week: {
        Args: { p_days: Json; p_user: string }
        Returns: undefined
      }
      owner_staff_days: {
        Args: { p_from: string; p_to: string; p_user?: string }
        Returns: {
          bad_day: boolean
          early_minutes: number
          first_in: string
          is_early: boolean
          is_late: boolean
          is_short: boolean
          last_out: string
          late_minutes: number
          override_kind: string
          override_note: string
          required_minutes: number
          scheduled: boolean
          shift_end: string
          shift_start: string
          short_minutes: number
          state: string
          user_id: string
          work_date: string
          worked_minutes: number
        }[]
      }
      owner_staff_payroll: {
        Args: { p_month: string }
        Returns: {
          absent_cut: number
          absent_days: number
          bad_day_cut: number
          bad_days: number
          cut_mode: string
          cut_percent: number
          day_pay: number
          days_present: number
          early_days: number
          excused_days: number
          flat_after_count: number
          has_settings: boolean
          late_days: number
          monthly_salary: number
          net_pay: number
          short_days: number
          total_cut: number
          user_id: string
          working_days: number
        }[]
      }
      owner_trainer_stats: {
        Args: { p_days?: number }
        Returns: {
          active_clients: number
          avg_visits_per_client: number
          client_visits: number
          clients_lapsed: number
          clients_renewed: number
          clients_with_plan: number
          display_name: string
          margin_percent: number
          membership_revenue: number
          owner_cut: number
          pt_fee_monthly: number
          trainer_pay: number
          trainer_user_id: string
        }[]
      }
      owner_undo_salary_payment: { Args: { p_id: string }; Returns: undefined }
      owner_utilization: {
        Args: { p_days?: number }
        Returns: {
          avg_people: number
          hour: number
          peak_people: number
        }[]
      }
      owner_visit_stats: {
        Args: { p_days?: number }
        Returns: {
          avg_minutes: number
          days_visited: number
          email: string
          full_name: string
          last_visit: string
          max_visits_in_day: number
          member_user_id: string
          multi_visit_days: number
          total_minutes: number
          visits: number
        }[]
      }
      process_attendance_event: {
        Args: {
          p_credential_hash: string
          p_device_identifier: string
          p_device_ts?: string
          p_event_id?: string
          p_event_type?: Database["public"]["Enums"]["attendance_event_type"]
          p_member_identifier: string
          p_payload_hash?: string
          p_sequence?: number
        }
        Returns: Json
      }
      rate_complaint_action: {
        Args: { p_complaint_id: string; p_note?: string; p_rating: number }
        Returns: undefined
      }
      record_invoice_payment: {
        Args: {
          p_amount: number
          p_idempotency: string
          p_invoice_id: string
          p_method: Database["public"]["Enums"]["payment_method"]
          p_notes: string
          p_reference: string
        }
        Returns: string
      }
      register_device: {
        Args: { p_identifier: string; p_name: string }
        Returns: Json
      }
      release_enrollment_claim: {
        Args: {
          p_credential_hash: string
          p_device_identifier: string
          p_fingerprint_id: number
        }
        Returns: Json
      }
      reopen_invoice: { Args: { p_invoice_id: string }; Returns: undefined }
      repeat_expense: {
        Args: { p_every?: string; p_expense_id: string }
        Returns: string
      }
      reserve_fingerprint_id: { Args: { p_token_hash: string }; Returns: Json }
      restore_member: { Args: { p_member: string }; Returns: undefined }
      review_community_request: {
        Args: { p_approve: boolean; p_complaint_id: string }
        Returns: undefined
      }
      revoke_device_mapping: {
        Args: { p_mapping_id: string }
        Returns: undefined
      }
      run_billing_jobs: { Args: Record<PropertyKey, never>; Returns: Json }
      run_chat_retention: { Args: Record<PropertyKey, never>; Returns: number }
      run_membership_jobs: { Args: Record<PropertyKey, never>; Returns: Json }
      save_health_profile: {
        Args: { p_consent?: boolean; p_data: Json; p_member?: string }
        Returns: undefined
      }
      sell_membership: {
        Args: {
          p_discount: number
          p_idempotency: string
          p_member_id: string
          p_method: Database["public"]["Enums"]["payment_method"]
          p_notes: string
          p_plan_id: string
          p_reference: string
          p_start_date: string
        }
        Returns: string
      }
      service_auth_user_by_email: { Args: { p_email: string }; Returns: string }
      set_client_fee: {
        Args: { p_fee: number; p_trainer_client_id: string }
        Returns: undefined
      }
      set_complaint_action: {
        Args: { p_action: string; p_complaint_id: string }
        Returns: undefined
      }
      set_complaint_status: {
        Args: {
          p_complaint_id: string
          p_status: Database["public"]["Enums"]["complaint_status"]
        }
        Returns: undefined
      }
      set_device_mapping: {
        Args: {
          p_device_id: string
          p_identifier: string
          p_member_user_id: string
        }
        Returns: undefined
      }
      set_device_status: {
        Args: {
          p_device_id: string
          p_status: Database["public"]["Enums"]["device_status"]
        }
        Returns: undefined
      }
      set_finance_target: {
        Args: { p_amount: number; p_month: string }
        Returns: undefined
      }
      set_gym_capacity: { Args: { p_max_capacity: number }; Returns: undefined }
      set_issue_repair_cost: {
        Args: { p_cost: number; p_issue_id: string }
        Returns: undefined
      }
      set_member_blocked: {
        Args: { p_blocked: boolean; p_member: string }
        Returns: undefined
      }
      set_membership_enforcement: {
        Args: { p_enabled: boolean }
        Returns: undefined
      }
      set_multiple_entries: { Args: { p_allowed: boolean }; Returns: undefined }
      set_my_details: {
        Args: { p_avatar_path: string; p_date_of_birth: string }
        Returns: undefined
      }
      set_my_gender_address: {
        Args: { p_address: string; p_gender: string }
        Returns: undefined
      }
      set_post_media: {
        Args: { p_path: string; p_post_id: string }
        Returns: undefined
      }
      set_share_transformation: { Args: { p_on: boolean }; Returns: boolean }
      set_trainer_margin: {
        Args: { p_percent: number; p_trainer_id: string }
        Returns: undefined
      }
      set_yoga_agenda: {
        Args: { p_agenda: string; p_date: string }
        Returns: undefined
      }
      staff_adjust_yoga_classes: {
        Args: { p_delta: number; p_member: string; p_note?: string }
        Returns: number
      }
      staff_assign_trainer: {
        Args: {
          p_member_id: string
          p_monthly_fee?: number
          p_trainer_id: string
        }
        Returns: string
      }
      staff_birthdays_today: {
        Args: Record<PropertyKey, never>
        Returns: {
          full_name: string
          phone: string
          turns: number
          user_id: string
        }[]
      }
      staff_daily_attendance: {
        Args: { p_day: string }
        Returns: {
          members: number
          visits: number
        }[]
      }
      staff_dues: {
        Args: { p_kind?: string }
        Returns: {
          amount_paid: number
          balance: number
          days_overdue: number
          due_on: string
          invoice_id: string
          invoice_number: string
          issued_on: string
          kinds: string[]
          member_name: string
          member_phone: string
          member_user_id: string
          total: number
        }[]
      }
      staff_end_trainer: { Args: { p_link_id: string }; Returns: undefined }
      staff_financial_summary: {
        Args: { p_from: string; p_to: string }
        Returns: {
          collected: number
          net: number
          payment_method: string
          payments: number
          refunded: number
        }[]
      }
      staff_hour_visitors: {
        Args: { p_days?: number; p_hour: number }
        Returns: {
          avatar_path: string
          full_name: string
          last_check_in: string
          member_user_id: string
          visits: number
        }[]
      }
      staff_member_classes: {
        Args: Record<PropertyKey, never>
        Returns: {
          days_left: number
          end_date: string
          full_name: string
          member_class: string
          phone: string
          plan_name: string
          user_id: string
        }[]
      }
      staff_member_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: number
          blocked: number
          ends_0_3: number
          ends_4_7: number
          ends_8_15: number
          expired: number
          inactive: number
          total: number
          waiting: number
        }[]
      }
      staff_member_directory: {
        Args: { p_include_deleted?: boolean }
        Returns: {
          avatar_path: string
          date_of_birth: string
          deleted_at: string
          email: string
          full_name: string
          group_ids: string[]
          member_class: string
          phone: string
          sub_end: string
          sub_plan: string
          sub_status: Database["public"]["Enums"]["subscription_status"]
          user_id: string
        }[]
      }
      staff_member_search: {
        Args: { p_query?: string }
        Returns: {
          email: string
          full_name: string
          inside: boolean
          phone: string
          sub_end: string
          sub_plan: string
          sub_status: Database["public"]["Enums"]["subscription_status"]
          user_id: string
        }[]
      }
      staff_record_registration_payment: {
        Args: {
          p_method: Database["public"]["Enums"]["payment_method"]
          p_plan: string
          p_reference?: string
          p_request: string
        }
        Returns: undefined
      }
      staff_renewals_due: {
        Args: { p_days?: number }
        Returns: {
          days_left: number
          end_date: string
          member_name: string
          member_phone: string
          member_user_id: string
          plan_name: string
          renewal_invoice_id: string
          renewal_invoice_number: string
          subscription_id: string
        }[]
      }
      staff_set_member_details: {
        Args: {
          p_avatar_path: string
          p_date_of_birth: string
          p_full_name: string
          p_member: string
          p_phone?: string
        }
        Returns: undefined
      }
      staff_set_member_gender_address: {
        Args: { p_address: string; p_gender: string; p_member: string }
        Returns: undefined
      }
      staff_set_member_photo: {
        Args: { p_member: string; p_path: string }
        Returns: undefined
      }
      staff_trainers: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_clients: number
          display_name: string
          user_id: string
        }[]
      }
      stop_recurring_expense: { Args: { p_id: string }; Returns: undefined }
      submit_registration: {
        Args: {
          p_email: string
          p_form_data?: Json
          p_full_name: string
          p_phone: string
          p_token_hash: string
          p_trainer_details?: Json
        }
        Returns: string
      }
      take_ai_quota: {
        Args: {
          p_feature: Database["public"]["Enums"]["ai_feature_type"]
          p_limit: number
          p_user: string
        }
        Returns: boolean
      }
      trainer_client_faces: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_path: string
          gender: string
          member_user_id: string
        }[]
      }
      trainer_my_clients: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          full_name: string
          last_visit: string
          link_id: string
          member_user_id: string
          phone: string
          started_on: string
          sub_end: string
          sub_status: Database["public"]["Enums"]["subscription_status"]
        }[]
      }
      trainer_results: {
        Args: { p_public_id: string }
        Returns: {
          bicep_change: number
          chest_change: number
          label: string
          waist_change: number
          weeks: number
          weight_change: number
        }[]
      }
      trainer_schedule_sessions: {
        Args: {
          p_days: string[]
          p_link_id: string
          p_minutes: number
          p_start: string
        }
        Returns: {
          day: string
          result: string
        }[]
      }
      trainers_present: { Args: Record<PropertyKey, never>; Returns: number }
      unfreeze_subscription: {
        Args: { p_subscription_id: string }
        Returns: undefined
      }
      update_equipment_cost: {
        Args: {
          p_amount: number
          p_cost_id: string
          p_incurred_on: string
          p_kind: string
          p_method?: Database["public"]["Enums"]["payment_method"]
          p_note: string
        }
        Returns: undefined
      }
      update_expense: {
        Args: {
          p_amount: number
          p_category: string
          p_expense_id: string
          p_incurred_on: string
          p_method?: Database["public"]["Enums"]["payment_method"]
          p_note: string
        }
        Returns: undefined
      }
      update_invoice_details: {
        Args: { p_due_on: string; p_invoice_id: string; p_notes: string }
        Returns: undefined
      }
      verify_refund: {
        Args: { p_reference: string; p_refund_id: string; p_success: boolean }
        Returns: undefined
      }
      void_invoice: {
        Args: { p_invoice_id: string; p_reason: string }
        Returns: undefined
      }
      yoga_leaderboard: {
        Args: { p_board: string; p_limit?: number }
        Returns: {
          display_name: string
          is_me: boolean
          rank: number
          value: number
        }[]
      }
      yoga_weekend: {
        Args: Record<PropertyKey, never>
        Returns: {
          agenda: string
          class_date: string
          closed: boolean
          coming: number
        }[]
      }
    }
    Enums: {
      ai_feature_type:
        | "WORKOUT_PLAN"
        | "GYM_ANALYSIS"
        | "COMPLAINT_SUMMARY"
        | "NUTRITION_REPORT"
      ai_job_status: "PENDING" | "COMPLETED" | "FAILED"
      app_role: "OWNER" | "RECEPTIONIST" | "TRAINER" | "MEMBER"
      appointment_status: "SCHEDULED" | "COMPLETED" | "CANCELLED" | "NO_SHOW"
      arrival_vote_status: "PLANNED" | "CANCELLED"
      attendance_event_type: "ENTRY" | "EXIT"
      attendance_processing_status: "RECEIVED" | "PROCESSED" | "REJECTED"
      attendance_session_status: "ACTIVE" | "COMPLETED" | "MANUALLY_CLOSED"
      certificate_review_status: "PENDING" | "VERIFIED" | "REJECTED"
      certificate_type:
        | "FITNESS"
        | "NUTRITION"
        | "COMPETITION"
        | "FIRST_AID"
        | "OTHER"
      complaint_category:
        | "EQUIPMENT"
        | "FACILITY"
        | "TRAINER"
        | "STAFF"
        | "MANAGEMENT"
        | "OTHER"
      complaint_priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
      complaint_status:
        | "SUBMITTED"
        | "UNDER_REVIEW"
        | "IN_PROGRESS"
        | "RESOLVED"
        | "REJECTED"
      complaint_visibility: "PRIVATE" | "COMMUNITY_PENDING" | "COMMUNITY"
      conversation_type: "DIRECT" | "GROUP" | "GYM_COMMUNITY"
      device_status: "ACTIVE" | "INACTIVE" | "REVOKED"
      equipment_issue_priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
      equipment_issue_status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED"
      equipment_status: "AVAILABLE" | "MAINTENANCE" | "RETIRED"
      gym_post_type: "ANNOUNCEMENT" | "OFFER" | "COMMUNITY" | "LOST_FOUND"
      invitation_status: "ACTIVE" | "REDEEMED" | "REVOKED"
      message_type: "TEXT" | "IMAGE" | "FILE" | "SYSTEM"
      payment_method:
        | "CASH"
        | "UPI"
        | "CARD"
        | "BANK_TRANSFER"
        | "ONLINE_GATEWAY"
        | "OTHER"
      payment_status: "PENDING" | "SUCCESS" | "FAILED"
      post_audience: "PUBLIC" | "MEMBERS" | "TRAINERS" | "ALL"
      post_status:
        | "DRAFT"
        | "PENDING_REVIEW"
        | "PUBLISHED"
        | "REJECTED"
        | "ARCHIVED"
      provisioning_status:
        | "NOT_STARTED"
        | "IN_PROGRESS"
        | "COMPLETED"
        | "FAILED"
      registration_status: "PENDING_REVIEW" | "APPROVED" | "REJECTED"
      registration_type: "MEMBER" | "TRAINER"
      subscription_status:
        | "PENDING_PAYMENT"
        | "SCHEDULED"
        | "ACTIVE"
        | "FROZEN"
        | "EXPIRED"
        | "CANCELLED"
      trainer_assignment_status: "ACTIVE" | "COMPLETED" | "CANCELLED"
      trainer_target_type: "REVENUE" | "CLIENT_COUNT" | "SESSION_COUNT"
      user_device_platform: "IOS" | "ANDROID" | "WEB"
      user_role_status: "ACTIVE" | "SUSPENDED"
      workout_plan_status: "DRAFT" | "ACTIVE" | "ARCHIVED"
      workout_plan_type: "TRAINER" | "AI"
      workout_response: "CONFIRMED" | "DISPUTED"
      workout_session_status: "DRAFT" | "SUBMITTED"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      ai_feature_type: [
        "WORKOUT_PLAN",
        "GYM_ANALYSIS",
        "COMPLAINT_SUMMARY",
        "NUTRITION_REPORT",
      ],
      ai_job_status: ["PENDING", "COMPLETED", "FAILED"],
      app_role: ["OWNER", "RECEPTIONIST", "TRAINER", "MEMBER"],
      appointment_status: ["SCHEDULED", "COMPLETED", "CANCELLED", "NO_SHOW"],
      arrival_vote_status: ["PLANNED", "CANCELLED"],
      attendance_event_type: ["ENTRY", "EXIT"],
      attendance_processing_status: ["RECEIVED", "PROCESSED", "REJECTED"],
      attendance_session_status: ["ACTIVE", "COMPLETED", "MANUALLY_CLOSED"],
      certificate_review_status: ["PENDING", "VERIFIED", "REJECTED"],
      certificate_type: [
        "FITNESS",
        "NUTRITION",
        "COMPETITION",
        "FIRST_AID",
        "OTHER",
      ],
      complaint_category: [
        "EQUIPMENT",
        "FACILITY",
        "TRAINER",
        "STAFF",
        "MANAGEMENT",
        "OTHER",
      ],
      complaint_priority: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      complaint_status: [
        "SUBMITTED",
        "UNDER_REVIEW",
        "IN_PROGRESS",
        "RESOLVED",
        "REJECTED",
      ],
      complaint_visibility: ["PRIVATE", "COMMUNITY_PENDING", "COMMUNITY"],
      conversation_type: ["DIRECT", "GROUP", "GYM_COMMUNITY"],
      device_status: ["ACTIVE", "INACTIVE", "REVOKED"],
      equipment_issue_priority: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      equipment_issue_status: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"],
      equipment_status: ["AVAILABLE", "MAINTENANCE", "RETIRED"],
      gym_post_type: ["ANNOUNCEMENT", "OFFER", "COMMUNITY", "LOST_FOUND"],
      invitation_status: ["ACTIVE", "REDEEMED", "REVOKED"],
      message_type: ["TEXT", "IMAGE", "FILE", "SYSTEM"],
      payment_method: [
        "CASH",
        "UPI",
        "CARD",
        "BANK_TRANSFER",
        "ONLINE_GATEWAY",
        "OTHER",
      ],
      payment_status: ["PENDING", "SUCCESS", "FAILED"],
      post_audience: ["PUBLIC", "MEMBERS", "TRAINERS", "ALL"],
      post_status: [
        "DRAFT",
        "PENDING_REVIEW",
        "PUBLISHED",
        "REJECTED",
        "ARCHIVED",
      ],
      provisioning_status: [
        "NOT_STARTED",
        "IN_PROGRESS",
        "COMPLETED",
        "FAILED",
      ],
      registration_status: ["PENDING_REVIEW", "APPROVED", "REJECTED"],
      registration_type: ["MEMBER", "TRAINER"],
      subscription_status: [
        "PENDING_PAYMENT",
        "SCHEDULED",
        "ACTIVE",
        "FROZEN",
        "EXPIRED",
        "CANCELLED",
      ],
      trainer_assignment_status: ["ACTIVE", "COMPLETED", "CANCELLED"],
      trainer_target_type: ["REVENUE", "CLIENT_COUNT", "SESSION_COUNT"],
      user_device_platform: ["IOS", "ANDROID", "WEB"],
      user_role_status: ["ACTIVE", "SUSPENDED"],
      workout_plan_status: ["DRAFT", "ACTIVE", "ARCHIVED"],
      workout_plan_type: ["TRAINER", "AI"],
      workout_response: ["CONFIRMED", "DISPUTED"],
      workout_session_status: ["DRAFT", "SUBMITTED"],
    },
  },
} as const
