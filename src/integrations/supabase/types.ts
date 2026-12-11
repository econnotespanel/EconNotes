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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          created_at: string
          details: string | null
          entity_id: string | null
          entity_type: string | null
          id: string
          user_email: string
          user_id: string
          user_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          user_email?: string
          user_id: string
          user_name?: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          user_email?: string
          user_id?: string
          user_name?: string
        }
        Relationships: []
      }
      announcement_views: {
        Row: {
          announcement_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      announcements: {
        Row: {
          attachment_name: string | null
          attachment_type: string | null
          attachment_url: string | null
          author_name: string
          content: string
          created_at: string
          edited_at: string | null
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          author_name?: string
          content: string
          created_at?: string
          edited_at?: string | null
          id?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          author_name?: string
          content?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      banners: {
        Row: {
          bg_color: string | null
          content: string
          created_at: string
          id: string
          is_active: boolean
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bg_color?: string | null
          content: string
          created_at?: string
          id?: string
          is_active?: boolean
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bg_color?: string | null
          content?: string
          created_at?: string
          id?: string
          is_active?: boolean
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      comments: {
        Row: {
          content: string
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          user_id: string
          user_name: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          user_id: string
          user_name?: string
        }
        Update: {
          content?: string
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          user_id?: string
          user_name?: string
        }
        Relationships: []
      }
      daily_trivia_answers: {
        Row: {
          answered_at: string
          attempt_id: string
          id: string
          is_correct: boolean
          question_index: number
          quiz_date: string
          selected_option: number
          user_id: string
          xp_awarded: number
        }
        ComputedFields: never
        Insert: {
          answered_at?: string
          attempt_id: string
          id?: string
          is_correct: boolean
          question_index: number
          quiz_date: string
          selected_option: number
          user_id: string
          xp_awarded?: number
        }
        Update: {
          answered_at?: string
          attempt_id?: string
          id?: string
          is_correct?: boolean
          question_index?: number
          quiz_date?: string
          selected_option?: number
          user_id?: string
          xp_awarded?: number
        }
        Relationships: [
          {
            foreignKeyName: "daily_trivia_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "daily_trivia_attempts"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_trivia_attempts: {
        Row: {
          answered_count: number
          cancel_reason: string | null
          cancelled_at: string | null
          completed_at: string | null
          correct_count: number
          current_index: number
          expires_at: string
          grace_expires_at: string | null
          grand_prize_awarded: boolean
          id: string
          last_activity_at: string
          last_heartbeat_at: string | null
          leave_count: number
          leave_started_at: string | null
          quiz_date: string
          reward_transaction_id: string | null
          session_token: string
          started_at: string
          status: string
          unlimited_expires_at: string | null
          user_id: string
          xp_credited: boolean
          xp_credited_at: string | null
          xp_earned: number
        }
        ComputedFields: never
        Insert: {
          answered_count?: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          correct_count?: number
          current_index?: number
          expires_at?: string
          grace_expires_at?: string | null
          grand_prize_awarded?: boolean
          id?: string
          last_activity_at?: string
          last_heartbeat_at?: string | null
          leave_count?: number
          leave_started_at?: string | null
          quiz_date: string
          reward_transaction_id?: string | null
          session_token?: string
          started_at?: string
          status?: string
          unlimited_expires_at?: string | null
          user_id: string
          xp_credited?: boolean
          xp_credited_at?: string | null
          xp_earned?: number
        }
        Update: {
          answered_count?: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          correct_count?: number
          current_index?: number
          expires_at?: string
          grace_expires_at?: string | null
          grand_prize_awarded?: boolean
          id?: string
          last_activity_at?: string
          last_heartbeat_at?: string | null
          leave_count?: number
          leave_started_at?: string | null
          quiz_date?: string
          reward_transaction_id?: string | null
          session_token?: string
          started_at?: string
          status?: string
          unlimited_expires_at?: string | null
          user_id?: string
          xp_credited?: boolean
          xp_credited_at?: string | null
          xp_earned?: number
        }
        Relationships: []
      }
      daily_trivia_daily_assignments: {
        Row: {
          assigned_user_id: string
          category: string
          concept_key: string | null
          created_at: string
          question_hash: string
          quiz_date: string
        }
        ComputedFields: never
        Insert: {
          assigned_user_id: string
          category?: string
          concept_key?: string | null
          created_at?: string
          question_hash: string
          quiz_date: string
        }
        Update: {
          assigned_user_id?: string
          category?: string
          concept_key?: string | null
          created_at?: string
          question_hash?: string
          quiz_date?: string
        }
        Relationships: []
      }
      daily_trivia_sets: {
        Row: {
          created_at: string
          questions: NonNullable<Json>
          quiz_date: string
          source_mode: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          questions: NonNullable<Json>
          quiz_date: string
          source_mode?: string
        }
        Update: {
          created_at?: string
          questions?: NonNullable<Json>
          quiz_date?: string
          source_mode?: string
        }
        Relationships: []
      }
      daily_trivia_used_questions: {
        Row: {
          category: string
          created_at: string
          question_hash: string
          quiz_date: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          question_hash: string
          quiz_date: string
        }
        Update: {
          category?: string
          created_at?: string
          question_hash?: string
          quiz_date?: string
        }
        Relationships: []
      }
      daily_trivia_user_history: {
        Row: {
          category: string
          concept_key: string | null
          created_at: string
          question_hash: string
          quiz_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          concept_key?: string | null
          created_at?: string
          question_hash: string
          quiz_date: string
          user_id: string
        }
        Update: {
          category?: string
          concept_key?: string | null
          created_at?: string
          question_hash?: string
          quiz_date?: string
          user_id?: string
        }
        Relationships: []
      }
      daily_trivia_user_sets: {
        Row: {
          created_at: string
          question_hashes: string[]
          questions: NonNullable<Json>
          quiz_date: string
          source_mode: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          question_hashes?: string[]
          questions: NonNullable<Json>
          quiz_date: string
          source_mode?: string
          user_id: string
        }
        Update: {
          created_at?: string
          question_hashes?: string[]
          questions?: NonNullable<Json>
          quiz_date?: string
          source_mode?: string
          user_id?: string
        }
        Relationships: []
      }
      friend_requests: {
        Row: {
          created_at: string
          id: string
          receiver_id: string
          sender_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          receiver_id: string
          sender_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          receiver_id?: string
          sender_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      kpss_attempts: {
        Row: {
          answers: NonNullable<Json>
          created_at: string
          difficulty: string | null
          duration_seconds: number | null
          id: string
          material_id: string | null
          score: number
          subject: string | null
          topic: string | null
          total_questions: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          created_at?: string
          difficulty?: string | null
          duration_seconds?: number | null
          id?: string
          material_id?: string | null
          score?: number
          subject?: string | null
          topic?: string | null
          total_questions?: number
          user_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          created_at?: string
          difficulty?: string | null
          duration_seconds?: number | null
          id?: string
          material_id?: string | null
          score?: number
          subject?: string | null
          topic?: string | null
          total_questions?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kpss_attempts_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "kpss_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      kpss_goals: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          label: string | null
          metric: string
          notified: boolean
          target: number
          updated_at: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          label?: string | null
          metric?: string
          notified?: boolean
          target?: number
          updated_at?: string
          user_id: string
          week_start: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          label?: string | null
          metric?: string
          notified?: boolean
          target?: number
          updated_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
      kpss_materials: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          difficulty: string
          id: string
          material_type: string
          model: string | null
          subject: string
          title: string
          topic: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string
          difficulty?: string
          id?: string
          material_type: string
          model?: string | null
          subject: string
          title: string
          topic?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          difficulty?: string
          id?: string
          material_type?: string
          model?: string | null
          subject?: string
          title?: string
          topic?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      kpss_presets: {
        Row: {
          created_at: string
          difficulty: string
          exam_group: string
          focus: string | null
          id: string
          last_used_at: string | null
          material_type: string
          name: string
          question_count: number
          subject: string
          topic: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          difficulty?: string
          exam_group: string
          focus?: string | null
          id?: string
          last_used_at?: string | null
          material_type?: string
          name: string
          question_count?: number
          subject: string
          topic?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          difficulty?: string
          exam_group?: string
          focus?: string | null
          id?: string
          last_used_at?: string | null
          material_type?: string
          name?: string
          question_count?: number
          subject?: string
          topic?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      kpss_reviews: {
        Row: {
          created_at: string
          due_at: string
          id: string
          last_result: number | null
          stage: number
          status: string
          subject: string | null
          topic: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          due_at?: string
          id?: string
          last_result?: number | null
          stage?: number
          status?: string
          subject?: string | null
          topic: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          due_at?: string
          id?: string
          last_result?: number | null
          stage?: number
          status?: string
          subject?: string | null
          topic?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      lucky_wheel_spins: {
        Row: {
          client_request_id: string | null
          created_at: string
          daily_period: string
          id: string
          points_after: number | null
          quota_bonus_added: number
          reward_amount: number
          reward_type: string
          segment_id: string
          transaction_id: string
          unlimited_expires_at: string | null
          user_id: string
          xp_awarded: number
          xp_credited: boolean
        }
        ComputedFields: never
        Insert: {
          client_request_id?: string | null
          created_at?: string
          daily_period: string
          id?: string
          points_after?: number | null
          quota_bonus_added?: number
          reward_amount: number
          reward_type: string
          segment_id: string
          transaction_id: string
          unlimited_expires_at?: string | null
          user_id: string
          xp_awarded?: number
          xp_credited?: boolean
        }
        Update: {
          client_request_id?: string | null
          created_at?: string
          daily_period?: string
          id?: string
          points_after?: number | null
          quota_bonus_added?: number
          reward_amount?: number
          reward_type?: string
          segment_id?: string
          transaction_id?: string
          unlimited_expires_at?: string | null
          user_id?: string
          xp_awarded?: number
          xp_credited?: boolean
        }
        Relationships: []
      }
      member_directory: {
        Row: {
          avatar_url: string | null
          department: string
          full_name: string
          grade: number | null
          hide_surname: boolean
          university: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          department: string
          full_name: string
          grade?: number | null
          hide_surname: boolean
          university: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          department?: string
          full_name?: string
          grade?: number | null
          hide_surname?: boolean
          university?: string
          user_id?: string
        }
        Relationships: []
      }
      message_reports: {
        Row: {
          created_at: string
          id: string
          message_id: string
          reason: string
          reported_user_id: string
          reporter_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          reason: string
          reported_user_id: string
          reporter_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          reason?: string
          reported_user_id?: string
          reporter_id?: string
          status?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          created_at: string
          id: string
          is_read: boolean
          receiver_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          is_read?: boolean
          receiver_id: string
          sender_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          is_read?: boolean
          receiver_id?: string
          sender_id?: string
        }
        Relationships: []
      }
      note_downloads: {
        Row: {
          created_at: string
          id: string
          note_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note_id?: string
          user_id?: string
        }
        Relationships: []
      }
      note_password_unlocks: {
        Row: {
          created_at: string
          expires_at: string
          note_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          note_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          note_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "note_password_unlocks_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
        ]
      }
      note_views: {
        Row: {
          created_at: string
          id: string
          note_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note_id?: string
          user_id?: string
        }
        Relationships: []
      }
      notes: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          course: string
          created_at: string
          department: string
          description: string | null
          edited_at: string | null
          file_name: string | null
          file_type: string | null
          file_url: string | null
          grade: number
          has_password: boolean | null
          hidden_by: string | null
          hidden_until: string | null
          id: string
          note_password: string | null
          rejection_reason: string | null
          semester: string
          status: string
          title: string
          university: string | null
          updated_at: string
          uploader_name: string
          user_id: string
          visibility_status: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          course: string
          created_at?: string
          department: string
          description?: string | null
          edited_at?: string | null
          file_name?: string | null
          file_type?: string | null
          file_url?: string | null
          grade: number
          has_password?: never
          hidden_by?: string | null
          hidden_until?: string | null
          id?: string
          note_password?: string | null
          rejection_reason?: string | null
          semester: string
          status?: string
          title: string
          university?: string | null
          updated_at?: string
          uploader_name?: string
          user_id: string
          visibility_status?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          course?: string
          created_at?: string
          department?: string
          description?: string | null
          edited_at?: string | null
          file_name?: string | null
          file_type?: string | null
          file_url?: string | null
          grade?: number
          has_password?: never
          hidden_by?: string | null
          hidden_until?: string | null
          id?: string
          note_password?: string | null
          rejection_reason?: string | null
          semester?: string
          status?: string
          title?: string
          university?: string | null
          updated_at?: string
          uploader_name?: string
          user_id?: string
          visibility_status?: string
        }
        Relationships: []
      }
      penalties: {
        Row: {
          created_at: string
          id: string
          is_permanent: boolean
          issued_by: string
          penalty_until: string | null
          reason: string
          user_id: string
          warning_number: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_permanent?: boolean
          issued_by: string
          penalty_until?: string | null
          reason: string
          user_id: string
          warning_number: number
        }
        Update: {
          created_at?: string
          id?: string
          is_permanent?: boolean
          issued_by?: string
          penalty_until?: string | null
          reason?: string
          user_id?: string
          warning_number?: number
        }
        Relationships: []
      }
      point_events: {
        Row: {
          amount: number
          created_at: string
          id: string
          reason: string
          transaction_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          reason: string
          transaction_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          reason?: string
          transaction_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          avatar_url: string | null
          birth_date: string | null
          created_at: string
          department: string
          full_name: string
          grade: number | null
          hide_surname: boolean
          id: string
          last_login: string | null
          manual_download_quota: number | null
          trivia_unlimited_until: string | null
          university: string
          updated_at: string
          user_id: string
          wheel_bonus_quota: number
          wheel_unlimited_until: string | null
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          avatar_url?: string | null
          birth_date?: string | null
          created_at?: string
          department?: string
          full_name?: string
          grade?: number | null
          hide_surname?: boolean
          id?: string
          last_login?: string | null
          manual_download_quota?: number | null
          trivia_unlimited_until?: string | null
          university?: string
          updated_at?: string
          user_id: string
          wheel_bonus_quota?: number
          wheel_unlimited_until?: string | null
        }
        Update: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          avatar_url?: string | null
          birth_date?: string | null
          created_at?: string
          department?: string
          full_name?: string
          grade?: number | null
          hide_surname?: boolean
          id?: string
          last_login?: string | null
          manual_download_quota?: number | null
          trivia_unlimited_until?: string | null
          university?: string
          updated_at?: string
          user_id?: string
          wheel_bonus_quota?: number
          wheel_unlimited_until?: string | null
        }
        Relationships: []
      }
      public_system_status: {
        Row: {
          academic_semester: string | null
          academic_week: number | null
          academic_week_label: string | null
          closed_until: string | null
          closure_image_url: string | null
          closure_message: string | null
          closure_mode: string
          closure_title: string | null
          id: string
          is_system_open: boolean
          note_upload_restricted: boolean
          note_view_restricted: boolean
        }
        ComputedFields: never
        Insert: {
          academic_semester?: string | null
          academic_week?: number | null
          academic_week_label?: string | null
          closed_until?: string | null
          closure_image_url?: string | null
          closure_message?: string | null
          closure_mode: string
          closure_title?: string | null
          id: string
          is_system_open: boolean
          note_upload_restricted: boolean
          note_view_restricted: boolean
        }
        Update: {
          academic_semester?: string | null
          academic_week?: number | null
          academic_week_label?: string | null
          closed_until?: string | null
          closure_image_url?: string | null
          closure_message?: string | null
          closure_mode?: string
          closure_title?: string | null
          id?: string
          is_system_open?: boolean
          note_upload_restricted?: boolean
          note_view_restricted?: boolean
        }
        Relationships: []
      }
      site_config: {
        Row: {
          brand_name: string
          created_at: string
          id: string
          logo_url: string | null
          pages: NonNullable<Json>
          tagline: string | null
          theme: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_name?: string
          created_at?: string
          id?: string
          logo_url?: string | null
          pages?: NonNullable<Json>
          tagline?: string | null
          theme?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          brand_name?: string
          created_at?: string
          id?: string
          logo_url?: string | null
          pages?: NonNullable<Json>
          tagline?: string | null
          theme?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      sms_2fa: {
        Row: {
          created_at: string
          phone: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          phone: string
          user_id: string
        }
        Update: {
          created_at?: string
          phone?: string
          user_id?: string
        }
        Relationships: []
      }
      sms_2fa_sessions: {
        Row: {
          session_id: string
          user_id: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          session_id: string
          user_id: string
          verified_at?: string
        }
        Update: {
          session_id?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: []
      }
      study_materials: {
        Row: {
          content: NonNullable<Json>
          course: string | null
          created_at: string
          exam_profile: Json | null
          id: string
          material_type: string
          model: string | null
          source_note_id: string | null
          source_type: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          course?: string | null
          created_at?: string
          exam_profile?: Json | null
          id?: string
          material_type: string
          model?: string | null
          source_note_id?: string | null
          source_type: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: NonNullable<Json>
          course?: string | null
          created_at?: string
          exam_profile?: Json | null
          id?: string
          material_type?: string
          model?: string | null
          source_note_id?: string | null
          source_type?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      study_progress: {
        Row: {
          attempts: number
          completed_at: string | null
          created_at: string
          id: string
          material_id: string
          score: number | null
          total_questions: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          id?: string
          material_id: string
          score?: number | null
          total_questions?: number | null
          user_id: string
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          id?: string
          material_id?: string
          score?: number | null
          total_questions?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_progress_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "study_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      study_reports: {
        Row: {
          created_at: string
          description: string
          id: string
          material_id: string | null
          screenshot_url: string | null
          section: string
          status: string
          user_email: string
          user_id: string
          user_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          material_id?: string | null
          screenshot_url?: string | null
          section: string
          status?: string
          user_email?: string
          user_id: string
          user_name?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          material_id?: string | null
          screenshot_url?: string | null
          section?: string
          status?: string
          user_email?: string
          user_id?: string
          user_name?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          academic_semester: string | null
          academic_week: number | null
          academic_week_label: string | null
          closed_until: string | null
          closure_image_url: string | null
          closure_message: string | null
          closure_mode: string
          closure_title: string | null
          id: string
          is_system_open: boolean
          note_upload_restricted: boolean
          note_view_restricted: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_semester?: string | null
          academic_week?: number | null
          academic_week_label?: string | null
          closed_until?: string | null
          closure_image_url?: string | null
          closure_message?: string | null
          closure_mode?: string
          closure_title?: string | null
          id?: string
          is_system_open?: boolean
          note_upload_restricted?: boolean
          note_view_restricted?: boolean
          updated_at?: string
        }
        Update: {
          academic_semester?: string | null
          academic_week?: number | null
          academic_week_label?: string | null
          closed_until?: string | null
          closure_image_url?: string | null
          closure_message?: string | null
          closure_mode?: string
          closure_title?: string | null
          id?: string
          is_system_open?: boolean
          note_upload_restricted?: boolean
          note_view_restricted?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
          id?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      user_points: {
        Row: {
          created_at: string
          current_streak: number
          id: string
          last_login_date: string | null
          longest_streak: number
          points: number
          total_logins: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_streak?: number
          id?: string
          last_login_date?: string | null
          longest_streak?: number
          points?: number
          total_logins?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          current_streak?: number
          id?: string
          last_login_date?: string | null
          longest_streak?: number
          points?: number
          total_logins?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      xp_transactions: {
        Row: {
          amount: number
          created_at: string
          id: string
          metadata: NonNullable<Json>
          points_after: number
          points_before: number
          reason: string
          source: string
          source_ref: string | null
          status: string
          transaction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          points_after?: number
          points_before?: number
          reason: string
          source: string
          source_ref?: string | null
          status?: string
          transaction_id: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          points_after?: number
          points_before?: number
          reason?: string
          source?: string
          source_ref?: string | null
          status?: string
          transaction_id?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_get_note_password: { Args: { _note_id: string }; Returns: string }
      admin_set_download_quota: {
        Args: { _quota: number; _user_id: string }
        Returns: boolean
      }
      award_daily_login: {
        Args: Record<PropertyKey, never>
        Returns: {
          already_claimed: boolean
          awarded: number
          current_streak: number
          longest_streak: number
          points: number
        }[]
      }
      award_points: {
        Args: { _amount: number; _reason: string }
        Returns: number
      }
      claim_gamification_reward: {
        Args: { _amount: number; _reason: string }
        Returns: {
          already_awarded: boolean
          awarded: number
          points: number
        }[]
      }
      claim_gamification_reward_core: {
        Args: {
          _amount: number
          _legacy: boolean
          _reason: string
          _request_id: string
        }
        Returns: {
          already_awarded: boolean
          awarded: number
          points: number
        }[]
      }
      claim_gamification_reward_v2: {
        Args: { _amount: number; _reason: string; _request_id: string }
        Returns: {
          already_awarded: boolean
          awarded: number
          points: number
        }[]
      }
      claim_monday_wheel_xp: {
        Args: { _amount: number; _spin_date?: string }
        Returns: {
          already_claimed: boolean
          awarded: number
          points: number
        }[]
      }
      claim_note_download_quota: {
        Args: { _note_id: string; _user_id: string }
        Returns: {
          allowed: boolean
          already_downloaded: boolean
          remaining: number
        }[]
      }
      credit_xp_atomic: {
        Args: {
          _amount: number
          _metadata?: Json
          _reason: string
          _source: string
          _source_ref?: string
          _transaction_id: string
          _user_id: string
        }
        Returns: {
          already_credited: boolean
          awarded: number
          points: number
          transaction_id: string
        }[]
      }
      daily_activity_points_total: {
        Args: { _day: string; _user_id: string }
        Returns: number
      }
      get_download_quota: {
        Args: { _user_id: string }
        Returns: {
          allowed_downloads: number
          approved_uploads: number
          can_download: boolean
          is_admin: boolean
          remaining: number
          total_downloads: number
        }[]
      }
      get_leaderboard: {
        Args: { _limit?: number }
        Returns: {
          avatar_url: string
          current_streak: number
          full_name: string
          points: number
          rank: number
          total_logins: number
          university: string
          user_id: string
        }[]
      }
      get_lucky_wheel_status: {
        Args: { _actor_user_id?: string }
        Returns: Json
      }
      get_wheel_period_bounds: {
        Args: { _now?: string }
        Returns: {
          daily_period: string
          is_monday: boolean
          next_day_reset_at: string
          next_monday_reset_at: string
          server_now: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_approved_unbanned_user: { Args: { _uid: string }; Returns: boolean }
      mask_display_name: {
        Args: { _full_name: string; _hide: boolean }
        Returns: string
      }
      promote_students_annual: {
        Args: Record<PropertyKey, never>
        Returns: {
          graduated_total: number
          promoted_total: number
        }[]
      }
      reconcile_missing_gamification_xp: {
        Args: { _apply?: boolean; _only_user_id?: string }
        Returns: Json
      }
      reconcile_my_missing_xp: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      spin_lucky_wheel: {
        Args: { _actor_user_id?: string; _client_request_id?: string }
        Returns: Json
      }
      trivia_cancel_attempt: {
        Args: { _actor_user_id?: string; _attempt_id: string; _reason?: string }
        Returns: Json
      }
      trivia_finalize_attempt: {
        Args: {
          _actor_user_id?: string
          _attempt_id: string
          _timed_out?: boolean
        }
        Returns: Json
      }
      trivia_heartbeat: {
        Args: { _actor_user_id?: string; _attempt_id: string }
        Returns: Json
      }
      trivia_mark_leave: {
        Args: { _actor_user_id?: string; _attempt_id: string; _reason?: string }
        Returns: Json
      }
      trivia_mark_return: {
        Args: { _actor_user_id?: string; _attempt_id: string }
        Returns: Json
      }
      verify_note_password: {
        Args: { _note_id: string; _password: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "student" | "akademisyen"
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
      app_role: ["admin", "student", "akademisyen"],
    },
  },
} as const
