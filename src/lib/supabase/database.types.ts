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
          report_data: Json
          report_type: string
        }
        Insert: {
          created_at?: string
          generated_by?: string | null
          id?: string
          period_end?: string | null
          period_start?: string | null
          report_data: Json
          report_type: string
        }
        Update: {
          created_at?: string
          generated_by?: string | null
          id?: string
          period_end?: string | null
          period_start?: string | null
          report_data?: Json
          report_type?: string
        }
        Relationships: []
      }
      arrival_votes: {
        Row: {
          arrival_date: string
          created_at: string
          expected_at: string
          id: string
          member_user_id: string
          status: Database["public"]["Enums"]["arrival_vote_status"]
          updated_at: string
        }
        Insert: {
          arrival_date: string
          created_at?: string
          expected_at: string
          id?: string
          member_user_id: string
          status?: Database["public"]["Enums"]["arrival_vote_status"]
          updated_at?: string
        }
        Update: {
          arrival_date?: string
          created_at?: string
          expected_at?: string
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
          metadata: Json
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: Json
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: Json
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
          assigned_to: string | null
          category: Database["public"]["Enums"]["complaint_category"]
          created_at: string
          created_by: string
          description: string
          id: string
          priority: Database["public"]["Enums"]["complaint_priority"]
          resolved_at: string | null
          status: Database["public"]["Enums"]["complaint_status"]
          title: string
          updated_at: string
          visibility: Database["public"]["Enums"]["complaint_visibility"]
          vote_count: number
        }
        Insert: {
          assigned_to?: string | null
          category: Database["public"]["Enums"]["complaint_category"]
          created_at?: string
          created_by: string
          description: string
          id?: string
          priority?: Database["public"]["Enums"]["complaint_priority"]
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["complaint_status"]
          title: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["complaint_visibility"]
          vote_count?: number
        }
        Update: {
          assigned_to?: string | null
          category?: Database["public"]["Enums"]["complaint_category"]
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          priority?: Database["public"]["Enums"]["complaint_priority"]
          resolved_at?: string | null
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
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          equipment_id: string
          id?: string
          incurred_on?: string
          kind: string
          note?: string | null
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
        Insert: {
          address?: string | null
          city?: string | null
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
      membership_plans: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          duration_days: number
          id: string
          is_active: boolean
          name: string
          price: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_days: number
          id?: string
          is_active?: boolean
          name: string
          price: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_days?: number
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          updated_at?: string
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
          data: Json
          id: string
          notification_type: string
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          data?: Json
          id?: string
          notification_type: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          data?: Json
          id?: string
          notification_type?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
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
          member_user_id: string
          notes: string | null
          paid_at: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          provider_reference: string | null
          recorded_by: string | null
          status: Database["public"]["Enums"]["payment_status"]
          subscription_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          currency_code?: string
          id?: string
          idempotency_key?: string
          member_user_id: string
          notes?: string | null
          paid_at?: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          provider_reference?: string | null
          recorded_by?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          subscription_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency_code?: string
          id?: string
          idempotency_key?: string
          member_user_id?: string
          notes?: string | null
          paid_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          provider_reference?: string | null
          recorded_by?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          subscription_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_subscription_member_fk"
            columns: ["subscription_id", "member_user_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id", "member_user_id"]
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
          avatar_path: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          avatar_path?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_path?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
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
      registration_requests: {
        Row: {
          auth_user_id: string | null
          created_at: string
          email: string | null
          form_data: Json
          full_name: string
          id: string
          invitation_id: string
          phone: string | null
          provisioning_status: Database["public"]["Enums"]["provisioning_status"]
          registration_type: Database["public"]["Enums"]["registration_type"]
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["registration_status"]
          submitted_at: string
          updated_at: string
        }
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          form_data?: Json
          full_name: string
          id?: string
          invitation_id: string
          phone?: string | null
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
          form_data?: Json
          full_name?: string
          id?: string
          invitation_id?: string
          phone?: string | null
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
          plan_name_snapshot: string
          price_at_purchase: number
          start_date: string
          status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          duration_days_snapshot: number
          end_date: string
          final_amount?: number | null
          id?: string
          member_user_id: string
          notes?: string | null
          plan_id: string
          plan_name_snapshot: string
          price_at_purchase: number
          start_date: string
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          duration_days_snapshot?: number
          end_date?: string
          final_amount?: number | null
          id?: string
          member_user_id?: string
          notes?: string | null
          plan_id?: string
          plan_name_snapshot?: string
          price_at_purchase?: number
          start_date?: string
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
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
          qualifications: Json
          request_id: string
          specializations: string[]
        }
        Insert: {
          bio?: string | null
          created_at?: string
          experience_years?: number | null
          qualifications?: Json
          request_id: string
          specializations?: string[]
        }
        Update: {
          bio?: string | null
          created_at?: string
          experience_years?: number | null
          qualifications?: Json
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
          verified_qualifications: Json
        }
        Insert: {
          bio?: string | null
          display_name: string
          experience_years?: number | null
          public_avatar_path?: string | null
          public_id: string
          specializations?: string[]
          updated_at?: string
          verified_qualifications?: Json
        }
        Update: {
          bio?: string | null
          display_name?: string
          experience_years?: number | null
          public_avatar_path?: string | null
          public_id?: string
          specializations?: string[]
          updated_at?: string
          verified_qualifications?: Json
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
          plan_data: Json
          plan_type: Database["public"]["Enums"]["workout_plan_type"]
          status: Database["public"]["Enums"]["workout_plan_status"]
          title: string
          trainer_user_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          goal?: string | null
          id?: string
          member_user_id: string
          plan_data: Json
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
          plan_data?: Json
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
          member_user_id: string
          session_date: string
          status: Database["public"]["Enums"]["workout_session_status"]
          submitted_at: string | null
          title: string
          trainer_client_id: string
          trainer_notes: string | null
          trainer_user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          member_user_id: string
          session_date?: string
          status?: Database["public"]["Enums"]["workout_session_status"]
          submitted_at?: string | null
          title: string
          trainer_client_id: string
          trainer_notes?: string | null
          trainer_user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          member_user_id?: string
          session_date?: string
          status?: Database["public"]["Enums"]["workout_session_status"]
          submitted_at?: string | null
          title?: string
          trainer_client_id?: string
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
          p_note?: string
        }
        Returns: string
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
      cancel_subscription: {
        Args: { p_reason: string; p_subscription_id: string }
        Returns: undefined
      }
      close_stale_sessions: { Args: never; Returns: number }
      confirm_fingerprint_enrollment: {
        Args: {
          p_credential_hash: string
          p_device_identifier: string
          p_fingerprint_id: number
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
      delete_post: { Args: { p_post_id: string }; Returns: undefined }
      device_heartbeat: {
        Args: { p_credential_hash: string; p_device_identifier: string }
        Returns: Json
      }
      expected_arrivals: {
        Args: never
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
      gym_capacity: { Args: never; Returns: number }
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
        Args: never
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
        Args: never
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
      list_fingerprint_reservations: {
        Args: never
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
      moderate_post: {
        Args: { p_action: string; p_post_id: string }
        Returns: undefined
      }
      my_posts: {
        Args: never
        Returns: {
          created_at: string
          id: string
          post_type: Database["public"]["Enums"]["gym_post_type"]
          status: Database["public"]["Enums"]["post_status"]
          title: string
        }[]
      }
      my_trainer: {
        Args: never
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
      owner_revenue_series: {
        Args: { p_grain: string; p_periods?: number }
        Returns: {
          bucket: string
          payments: number
          repair_cost: number
          revenue: number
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
      register_device: {
        Args: { p_identifier: string; p_name: string }
        Returns: Json
      }
      reserve_fingerprint_id: { Args: { p_token_hash: string }; Returns: Json }
      review_community_request: {
        Args: { p_approve: boolean; p_complaint_id: string }
        Returns: undefined
      }
      revoke_device_mapping: {
        Args: { p_mapping_id: string }
        Returns: undefined
      }
      run_membership_jobs: { Args: never; Returns: Json }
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
      set_client_fee: {
        Args: { p_fee: number; p_trainer_client_id: string }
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
      set_gym_capacity: { Args: { p_max_capacity: number }; Returns: undefined }
      set_issue_repair_cost: {
        Args: { p_cost: number; p_issue_id: string }
        Returns: undefined
      }
      set_trainer_margin: {
        Args: { p_percent: number; p_trainer_id: string }
        Returns: undefined
      }
      staff_assign_trainer: {
        Args: {
          p_member_id: string
          p_monthly_fee?: number
          p_trainer_id: string
        }
        Returns: string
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
      staff_trainers: {
        Args: never
        Returns: {
          active_clients: number
          display_name: string
          user_id: string
        }[]
      }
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
      trainer_my_clients: {
        Args: never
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
      trainers_present: { Args: never; Returns: number }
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
          p_note: string
        }
        Returns: undefined
      }
      verify_refund: {
        Args: { p_reference: string; p_refund_id: string; p_success: boolean }
        Returns: undefined
      }
    }
    Enums: {
      ai_feature_type: "WORKOUT_PLAN" | "GYM_ANALYSIS" | "COMPLAINT_SUMMARY"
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
      ai_feature_type: ["WORKOUT_PLAN", "GYM_ANALYSIS", "COMPLAINT_SUMMARY"],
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
