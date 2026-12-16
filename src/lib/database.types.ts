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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      apns_device: {
        Row: {
          alerts: boolean
          created_at: string
          id: string
          last_seen_at: string
          timezone: string | null
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alerts?: boolean
          created_at?: string
          id?: string
          last_seen_at?: string
          timezone?: string | null
          token: string
          user_id: string
        }
        Update: {
          alerts?: boolean
          created_at?: string
          id?: string
          last_seen_at?: string
          timezone?: string | null
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      apple_token: {
        Row: {
          refresh_token: string
          revoked_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          refresh_token: string
          revoked_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          refresh_token?: string
          revoked_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      bodyweight_log: {
        Row: {
          created_at: string
          date: string
          id: string
          user_id: string
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date?: string
          id?: string
          user_id: string
          weight_kg: number
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          user_id?: string
          weight_kg?: number
        }
        Relationships: []
      }
      deleted_session: {
        Row: {
          deleted_at: string
          id: string
          payload: NonNullable<Json>
          session_date: string
          session_id: string
          title: string | null
          user_id: string
          working_sets: number
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          id?: string
          payload: NonNullable<Json>
          session_date: string
          session_id: string
          title?: string | null
          user_id: string
          working_sets?: number
        }
        Update: {
          deleted_at?: string
          id?: string
          payload?: NonNullable<Json>
          session_date?: string
          session_id?: string
          title?: string | null
          user_id?: string
          working_sets?: number
        }
        Relationships: []
      }
      exercise: {
        Row: {
          archived_at: string | null
          created_at: string
          default_rep_range: string | null
          equipment: string | null
          id: string
          mechanic: string | null
          name: string
          primary_muscle: Database["public"]["Enums"]["muscle_group"]
          secondary_muscles: Database["public"]["Enums"]["muscle_group"][]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          default_rep_range?: string | null
          equipment?: string | null
          id?: string
          mechanic?: string | null
          name: string
          primary_muscle: Database["public"]["Enums"]["muscle_group"]
          secondary_muscles?: Database["public"]["Enums"]["muscle_group"][]
          user_id?: string | null
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          default_rep_range?: string | null
          equipment?: string | null
          id?: string
          mechanic?: string | null
          name?: string
          primary_muscle?: Database["public"]["Enums"]["muscle_group"]
          secondary_muscles?: Database["public"]["Enums"]["muscle_group"][]
          user_id?: string | null
        }
        Relationships: []
      }
      exercise_note: {
        Row: {
          exercise_id: string
          note: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          exercise_id: string
          note: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          exercise_id?: string
          note?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_note_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercise"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_log: {
        Row: {
          created_at: string
          kind: string
          period: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          kind: string
          period: string
          user_id: string
        }
        Update: {
          created_at?: string
          kind?: string
          period?: string
          user_id?: string
        }
        Relationships: []
      }
      profile: {
        Row: {
          birth_date: string | null
          birth_year: number | null
          created_at: string
          display_name: string | null
          height_cm: number | null
          onboarded_at: string | null
          recap_sent_on: string | null
          reminder_hour: number | null
          sex: string | null
          user_id: string
          weekly_recap: boolean
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          birth_year?: number | null
          created_at?: string
          display_name?: string | null
          height_cm?: number | null
          onboarded_at?: string | null
          recap_sent_on?: string | null
          reminder_hour?: number | null
          sex?: string | null
          user_id: string
          weekly_recap?: boolean
        }
        Update: {
          birth_date?: string | null
          birth_year?: number | null
          created_at?: string
          display_name?: string | null
          height_cm?: number | null
          onboarded_at?: string | null
          recap_sent_on?: string | null
          reminder_hour?: number | null
          sex?: string | null
          user_id?: string
          weekly_recap?: boolean
        }
        Relationships: []
      }
      program: {
        Row: {
          created_at: string
          duration_weeks: number
          from_preset: boolean
          id: string
          is_active: boolean
          name: string
          notes: string | null
          paused_at: string | null
          pauses: NonNullable<Json>
          restarted_at: string | null
          start_date: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_weeks?: number
          from_preset?: boolean
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          paused_at?: string | null
          pauses?: NonNullable<Json>
          restarted_at?: string | null
          start_date?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          duration_weeks?: number
          from_preset?: boolean
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          paused_at?: string | null
          pauses?: NonNullable<Json>
          restarted_at?: string | null
          start_date?: string | null
          user_id?: string
        }
        Relationships: []
      }
      program_day: {
        Row: {
          id: string
          label: string | null
          position: number
          program_id: string
          template_id: string | null
          user_id: string
          weekday: number | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          label?: string | null
          position?: number
          program_id: string
          template_id?: string | null
          user_id: string
          weekday?: number | null
        }
        Update: {
          id?: string
          label?: string | null
          position?: number
          program_id?: string
          template_id?: string | null
          user_id?: string
          weekday?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "program_day_program_id_fkey"
            columns: ["program_id", "user_id"]
            isOneToOne: false
            referencedRelation: "program"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "program_day_template_id_fkey"
            columns: ["template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_template"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      program_skip: {
        Row: {
          created_at: string
          date: string
          id: string
          program_day_id: string | null
          program_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date?: string
          id?: string
          program_day_id?: string | null
          program_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          program_day_id?: string | null
          program_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "program_skip_program_day_id_fkey"
            columns: ["program_day_id", "user_id"]
            isOneToOne: false
            referencedRelation: "program_day"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "program_skip_program_id_fkey"
            columns: ["program_id", "user_id"]
            isOneToOne: false
            referencedRelation: "program"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      push_subscription: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          timezone: string | null
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          timezone?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          timezone?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      session: {
        Row: {
          created_at: string
          date: string
          duration_min: number | null
          finished_at: string | null
          id: string
          notes: string | null
          planned_per_week: number | null
          program_day_id: string | null
          program_id: string | null
          template_id: string | null
          title: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date?: string
          duration_min?: number | null
          finished_at?: string | null
          id?: string
          notes?: string | null
          planned_per_week?: number | null
          program_day_id?: string | null
          program_id?: string | null
          template_id?: string | null
          title?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          duration_min?: number | null
          finished_at?: string | null
          id?: string
          notes?: string | null
          planned_per_week?: number | null
          program_day_id?: string | null
          program_id?: string | null
          template_id?: string | null
          title?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_program_day_id_fkey"
            columns: ["program_day_id", "user_id"]
            isOneToOne: false
            referencedRelation: "program_day"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "session_program_id_fkey"
            columns: ["program_id", "user_id"]
            isOneToOne: false
            referencedRelation: "program"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "session_template_id_fkey"
            columns: ["template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_template"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      session_exercise: {
        Row: {
          ended_at: string | null
          exercise_id: string
          id: string
          note: string | null
          position: number
          rest_seconds: number | null
          session_id: string
          superset: number | null
          target_rep_range: string | null
          target_sets: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ended_at?: string | null
          exercise_id: string
          id?: string
          note?: string | null
          position?: number
          rest_seconds?: number | null
          session_id: string
          superset?: number | null
          target_rep_range?: string | null
          target_sets?: number | null
          user_id: string
        }
        Update: {
          ended_at?: string | null
          exercise_id?: string
          id?: string
          note?: string | null
          position?: number
          rest_seconds?: number | null
          session_id?: string
          superset?: number | null
          target_rep_range?: string | null
          target_sets?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_exercise_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercise"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_exercise_session_id_fkey"
            columns: ["session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "session"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "session_exercise_session_id_fkey"
            columns: ["session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "v_session_summary"
            referencedColumns: ["session_id", "user_id"]
          },
        ]
      }
      set: {
        Row: {
          created_at: string
          id: string
          is_completed: boolean
          is_warmup: boolean
          kind: string | null
          reps: number
          rpe: number | null
          session_exercise_id: string
          set_number: number
          user_id: string
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_completed?: boolean
          is_warmup?: boolean
          kind?: string | null
          reps: number
          rpe?: number | null
          session_exercise_id: string
          set_number: number
          user_id: string
          weight_kg: number
        }
        Update: {
          created_at?: string
          id?: string
          is_completed?: boolean
          is_warmup?: boolean
          kind?: string | null
          reps?: number
          rpe?: number | null
          session_exercise_id?: string
          set_number?: number
          user_id?: string
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "set_session_exercise_id_fkey"
            columns: ["session_exercise_id", "user_id"]
            isOneToOne: false
            referencedRelation: "session_exercise"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      template_exercise: {
        Row: {
          exercise_id: string
          id: string
          note: string | null
          position: number
          rest_seconds: number | null
          superset: number | null
          target_rep_range: string | null
          target_sets: number | null
          template_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          exercise_id: string
          id?: string
          note?: string | null
          position?: number
          rest_seconds?: number | null
          superset?: number | null
          target_rep_range?: string | null
          target_sets?: number | null
          template_id: string
          user_id: string
        }
        Update: {
          exercise_id?: string
          id?: string
          note?: string | null
          position?: number
          rest_seconds?: number | null
          superset?: number | null
          target_rep_range?: string | null
          target_sets?: number | null
          template_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_exercise_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercise"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "template_exercise_template_id_fkey"
            columns: ["template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_template"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      watch_link: {
        Row: {
          created_at: string
          id: string
          kind: string
          last_seen_at: string | null
          token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          last_seen_at?: string | null
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          last_seen_at?: string | null
          token_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      workout_template: {
        Row: {
          created_at: string
          day_label: string | null
          from_preset: boolean
          id: string
          name: string
          position: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_label?: string | null
          from_preset?: boolean
          id?: string
          name: string
          position?: number
          user_id: string
        }
        Update: {
          created_at?: string
          day_label?: string | null
          from_preset?: boolean
          id?: string
          name?: string
          position?: number
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      v_exercise_progression: {
        Row: {
          best_est_1rm: number | null
          best_set_volume: number | null
          exercise_id: string | null
          exercise_name: string | null
          session_date: string | null
          session_id: string | null
          session_started_at: string | null
          top_weight: number | null
          user_id: string | null
          volume: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "session_exercise_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercise"
            referencedColumns: ["id"]
          },
        ]
      }
      v_session_summary: {
        Row: {
          created_at: string | null
          duration_min: number | null
          exercise_count: number | null
          finished_at: string | null
          planned_per_week: number | null
          program_day_id: string | null
          program_id: string | null
          session_date: string | null
          session_id: string | null
          template_id: string | null
          title: string | null
          total_volume: number | null
          user_id: string | null
          working_sets: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "session_program_day_id_fkey"
            columns: ["program_day_id", "user_id"]
            isOneToOne: false
            referencedRelation: "program_day"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "session_program_id_fkey"
            columns: ["program_id", "user_id"]
            isOneToOne: false
            referencedRelation: "program"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "session_template_id_fkey"
            columns: ["template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_template"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      v_weekly_sets_per_muscle: {
        Row: {
          muscle: Database["public"]["Enums"]["muscle_group"] | null
          sets: number | null
          user_id: string | null
          volume: number | null
          week: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_working_set: {
        Row: {
          est_1rm: number | null
          exercise_id: string | null
          exercise_name: string | null
          kind: string | null
          primary_muscle: Database["public"]["Enums"]["muscle_group"] | null
          reps: number | null
          rpe: number | null
          secondary_muscles:
            | Database["public"]["Enums"]["muscle_group"][]
            | null
          session_date: string | null
          session_exercise_id: string | null
          session_id: string | null
          session_started_at: string | null
          set_id: string | null
          set_number: number | null
          user_id: string | null
          volume: number | null
          weight_kg: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "session_exercise_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercise"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      apply_superset_changes: {
        Args: { p_changes: Json; p_table: string }
        Returns: undefined
      }
      claim_apns_device: {
        Args: { p_alerts?: boolean; p_timezone?: string; p_token: string }
        Returns: undefined
      }
      claim_push_subscription: {
        Args: {
          p_auth: string
          p_endpoint: string
          p_p256dh: string
          p_timezone?: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      clear_history: { Args: Record<PropertyKey, never>; Returns: undefined }
      complete_onboarding: {
        Args: {
          p_birth_date?: string
          p_display_name?: string
          p_height_cm?: number
          p_sex?: string
          p_weigh_date?: string
          p_weight_kg?: number
        }
        Returns: boolean
      }
      create_program: {
        Args: {
          p_duration_weeks: number
          p_name: string
          p_set_active: boolean
          p_start_date: string
          p_template_ids: string[]
        }
        Returns: string
      }
      discard_session: { Args: { p_session: string }; Returns: string }
      exercise_stats: {
        Args: { p_exclude_session?: string; p_user?: string }
        Returns: {
          best_est_1rm: number
          best_reps: number
          best_set_volume: number
          best_weight_kg: number
          exercise_id: string
          exercise_name: string
          first_est_1rm: number
          last_est_1rm: number
          primary_muscle: Database["public"]["Enums"]["muscle_group"]
          sessions_logged: number
          top_weight_kg: number
        }[]
      }
      last_performances: {
        Args: { p_exclude_session?: string; p_exercise_ids: string[] }
        Returns: {
          exercise_id: string
          reps: number
          rpe: number
          session_date: string
          set_number: number
          weight_kg: number
        }[]
      }
      level_sets: {
        Args: {
          p_body_names: string[]
          p_exclude_session?: string
          p_names: string[]
          p_since: string
          p_user?: string
        }
        Returns: {
          bodyweight_kg: number
          exercise_id: string
          exercise_name: string
          reps: number
          session_date: string
          session_id: string
          weight_kg: number
        }[]
      }
      lift_record_dates: {
        Args: { p_user?: string }
        Returns: {
          exercise_id: string
          record_date: string
          sessions_before: number
        }[]
      }
      lift_trends: {
        Args: { p_lifts?: number; p_points?: number; p_user?: string }
        Returns: {
          best_est_1rm: number
          exercise_id: string
          exercise_name: string
          session_date: string
        }[]
      }
      load_preset: {
        Args: { p_days: Json; p_name: string; p_today: string; p_weeks: number }
        Returns: string
      }
      log_sets: { Args: { p_rows: Json; p_user?: string }; Returns: Json }
      move_program_day: {
        Args: { p_direction: string; p_id: string }
        Returns: undefined
      }
      move_template_exercise: {
        Args: { p_direction: string; p_id: string }
        Returns: undefined
      }
      purge_abandoned_templates: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      purge_deleted_sessions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      recent_records: {
        Args: { p_limit?: number }
        Returns: {
          exercise_id: string
          exercise_name: string
          kind: string
          previous: number
          session_date: string
          session_id: string
          value: number
        }[]
      }
      rep_range_weekly: {
        Args: { p_since: string }
        Returns: {
          endurance: number
          hypertrophy: number
          strength: number
          week: string
        }[]
      }
      repeat_session: {
        Args: { p_date?: string; p_session: string }
        Returns: string
      }
      restart_program: {
        Args: { p_id: string; p_today: string }
        Returns: undefined
      }
      restore_session: { Args: { p_id: string }; Returns: string }
      set_active_program: {
        Args: { p_active: boolean; p_id: string; p_today: string }
        Returns: undefined
      }
      start_session: {
        Args: {
          p_date?: string
          p_program_day_id?: string
          p_template_id?: string
          p_user?: string
        }
        Returns: string
      }
      start_watch_session: {
        Args: {
          p_date?: string
          p_program_day_id?: string
          p_started_at?: string
          p_template_id?: string
          p_user?: string
        }
        Returns: string
      }
      swap_session_exercise: {
        Args: { p_exercise: string; p_id: string }
        Returns: Json
      }
      template_from_session: {
        Args: { p_name: string; p_session: string }
        Returns: string
      }
      trash_session: { Args: { p_session: string }; Returns: string }
      watch_last_performances: {
        Args: {
          p_exclude_session?: string
          p_exercise_ids: string[]
          p_user: string
        }
        Returns: {
          exercise_id: string
          reps: number
          rpe: number
          session_date: string
          set_number: number
          weight_kg: number
        }[]
      }
    }
    Enums: {
      muscle_group:
        | "chest"
        | "back"
        | "side_delt"
        | "rear_delt"
        | "front_delt"
        | "biceps"
        | "triceps"
        | "quads"
        | "hamstrings"
        | "glutes"
        | "calves"
        | "abs"
        | "forearms"
        | "traps"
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
      muscle_group: [
        "chest",
        "back",
        "side_delt",
        "rear_delt",
        "front_delt",
        "biceps",
        "triceps",
        "quads",
        "hamstrings",
        "glutes",
        "calves",
        "abs",
        "forearms",
        "traps",
      ],
    },
  },
} as const
