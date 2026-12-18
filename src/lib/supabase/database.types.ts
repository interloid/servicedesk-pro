export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      attachments: {
        Row: {
          checksum: string | null;
          created_at: string;
          extension: string | null;
          filename: string;
          id: string;
          message_id: string | null;
          mime: string;
          original_filename: string;
          size: number;
          storage_path: string;
          tenant_id: string;
          ticket_id: string;
          updated_at: string;
          uploaded_by: string | null;
        };
        Insert: {
          checksum?: string | null;
          created_at?: string;
          extension?: string | null;
          filename: string;
          id?: string;
          message_id?: string | null;
          mime: string;
          original_filename: string;
          size: number;
          storage_path: string;
          tenant_id: string;
          ticket_id: string;
          updated_at?: string;
          uploaded_by?: string | null;
        };
        Update: {
          checksum?: string | null;
          created_at?: string;
          extension?: string | null;
          filename?: string;
          id?: string;
          message_id?: string | null;
          mime?: string;
          original_filename?: string;
          size?: number;
          storage_path?: string;
          tenant_id?: string;
          ticket_id?: string;
          updated_at?: string;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "attachments_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "ticket_messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_usage_events: {
        Row: {
          action: string;
          created_at: string;
          finished_at: string | null;
          id: string;
          input_tokens: number;
          model: string | null;
          output_tokens: number;
          provider: string | null;
          status: string;
          tenant_id: string;
          ticket_id: string | null;
          user_id: string | null;
        };
        Insert: {
          action: string;
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          input_tokens?: number;
          model?: string | null;
          output_tokens?: number;
          provider?: string | null;
          status?: string;
          tenant_id: string;
          ticket_id?: string | null;
          user_id?: string | null;
        };
        Update: {
          action?: string;
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          input_tokens?: number;
          model?: string | null;
          output_tokens?: number;
          provider?: string | null;
          status?: string;
          tenant_id?: string;
          ticket_id?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          action: Database["public"]["Enums"]["audit_action"];
          actor_id: string | null;
          created_at: string;
          entity: string;
          entity_id: string | null;
          id: string;
          ip: unknown;
          meta_json: Json | null;
          module: string;
          result: string;
          tenant_id: string | null;
          user_agent: string | null;
        };
        Insert: {
          action: Database["public"]["Enums"]["audit_action"];
          actor_id?: string | null;
          created_at?: string;
          entity: string;
          entity_id?: string | null;
          id?: string;
          ip?: unknown;
          meta_json?: Json | null;
          module?: string;
          result?: string;
          tenant_id?: string | null;
          user_agent?: string | null;
        };
        Update: {
          action?: Database["public"]["Enums"]["audit_action"];
          actor_id?: string | null;
          created_at?: string;
          entity?: string;
          entity_id?: string | null;
          id?: string;
          ip?: unknown;
          meta_json?: Json | null;
          module?: string;
          result?: string;
          tenant_id?: string | null;
          user_agent?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_logs_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      business_hours: {
        Row: {
          created_at: string | null;
          holidays_json: Json;
          id: string;
          name: string;
          schedule_json: Json;
          tenant_id: string;
          timezone_id: string;
          updated_at: string | null;
        };
        Insert: {
          created_at?: string | null;
          holidays_json?: Json;
          id?: string;
          name: string;
          schedule_json: Json;
          tenant_id: string;
          timezone_id: string;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          holidays_json?: Json;
          id?: string;
          name?: string;
          schedule_json?: Json;
          tenant_id?: string;
          timezone_id?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "business_hours_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_hours_timezone_id_fkey";
            columns: ["timezone_id"];
            isOneToOne: false;
            referencedRelation: "timezones";
            referencedColumns: ["id"];
          },
        ];
      };
      csat_ratings: {
        Row: {
          agent_user_id: string | null;
          comment: string | null;
          created_at: string;
          customer_id: string;
          id: string;
          resolved_at: string;
          score: number;
          tenant_id: string;
          ticket_id: string;
          updated_at: string;
        };
        Insert: {
          agent_user_id?: string | null;
          comment?: string | null;
          created_at?: string;
          customer_id: string;
          id?: string;
          resolved_at: string;
          score: number;
          tenant_id: string;
          ticket_id: string;
          updated_at?: string;
        };
        Update: {
          agent_user_id?: string | null;
          comment?: string | null;
          created_at?: string;
          customer_id?: string;
          id?: string;
          resolved_at?: string;
          score?: number;
          tenant_id?: string;
          ticket_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "csat_ratings_agent_user_id_fkey";
            columns: ["agent_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "csat_ratings_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "csat_ratings_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "csat_ratings_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      customers: {
        Row: {
          company: string | null;
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          phone: string | null;
          portal_last_login_at: string | null;
          portal_onboarded_at: string | null;
          portal_password_prompted_at: string | null;
          portal_user_id: string | null;
          tenant_id: string;
          updated_at: string;
        };
        Insert: {
          company?: string | null;
          created_at?: string;
          email: string;
          full_name: string;
          id?: string;
          phone?: string | null;
          portal_last_login_at?: string | null;
          portal_onboarded_at?: string | null;
          portal_password_prompted_at?: string | null;
          portal_user_id?: string | null;
          tenant_id: string;
          updated_at?: string;
        };
        Update: {
          company?: string | null;
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          phone?: string | null;
          portal_last_login_at?: string | null;
          portal_onboarded_at?: string | null;
          portal_password_prompted_at?: string | null;
          portal_user_id?: string | null;
          tenant_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customers_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      email_jobs: {
        Row: {
          attempts: number;
          created_at: string;
          id: string;
          kind: string;
          last_error: string | null;
          locked_at: string | null;
          max_attempts: number;
          payload: Json;
          run_after: string;
          sent_at: string | null;
          status: string;
          tenant_id: string | null;
          updated_at: string;
        };
        Insert: {
          attempts?: number;
          created_at?: string;
          id?: string;
          kind: string;
          last_error?: string | null;
          locked_at?: string | null;
          max_attempts?: number;
          payload?: Json;
          run_after?: string;
          sent_at?: string | null;
          status?: string;
          tenant_id?: string | null;
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          id?: string;
          kind?: string;
          last_error?: string | null;
          locked_at?: string | null;
          max_attempts?: number;
          payload?: Json;
          run_after?: string;
          sent_at?: string | null;
          status?: string;
          tenant_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "email_jobs_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      email_inbound_events: {
        Row: {
          created_at: string;
          customer_id: string | null;
          error_category: string | null;
          error_message: string | null;
          id: string;
          ignore_reason: string | null;
          in_reply_to: string | null;
          integration_id: string;
          locked_at: string | null;
          max_retries: number;
          message_id: string | null;
          next_attempt_at: string;
          outcome: string | null;
          processed_at: string | null;
          provider: string;
          provider_message_id: string;
          provider_thread_id: string | null;
          received_at: string | null;
          recipient_email: string | null;
          references_header: string | null;
          retry_count: number;
          sender_email: string | null;
          sender_name: string | null;
          status: string;
          subject: string | null;
          tenant_id: string;
          ticket_id: string | null;
          ticket_message_id: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          customer_id?: string | null;
          error_category?: string | null;
          error_message?: string | null;
          id?: string;
          ignore_reason?: string | null;
          in_reply_to?: string | null;
          integration_id: string;
          locked_at?: string | null;
          max_retries?: number;
          message_id?: string | null;
          next_attempt_at?: string;
          outcome?: string | null;
          processed_at?: string | null;
          provider: string;
          provider_message_id: string;
          provider_thread_id?: string | null;
          received_at?: string | null;
          recipient_email?: string | null;
          references_header?: string | null;
          retry_count?: number;
          sender_email?: string | null;
          sender_name?: string | null;
          status?: string;
          subject?: string | null;
          tenant_id: string;
          ticket_id?: string | null;
          ticket_message_id?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          customer_id?: string | null;
          error_category?: string | null;
          error_message?: string | null;
          id?: string;
          ignore_reason?: string | null;
          in_reply_to?: string | null;
          integration_id?: string;
          locked_at?: string | null;
          max_retries?: number;
          message_id?: string | null;
          next_attempt_at?: string;
          outcome?: string | null;
          processed_at?: string | null;
          provider?: string;
          provider_message_id?: string;
          provider_thread_id?: string | null;
          received_at?: string | null;
          recipient_email?: string | null;
          references_header?: string | null;
          retry_count?: number;
          sender_email?: string | null;
          sender_name?: string | null;
          status?: string;
          subject?: string | null;
          tenant_id?: string;
          ticket_id?: string | null;
          ticket_message_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "email_inbound_events_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      email_sync_jobs: {
        Row: {
          attempts: number;
          completed_at: string | null;
          created_at: string;
          history_id: string | null;
          id: string;
          integration_id: string;
          kind: string;
          last_error: string | null;
          locked_at: string | null;
          max_attempts: number;
          reason: string;
          run_after: string;
          status: string;
          tenant_id: string;
          updated_at: string;
        };
        Insert: {
          attempts?: number;
          completed_at?: string | null;
          created_at?: string;
          history_id?: string | null;
          id?: string;
          integration_id: string;
          kind?: string;
          last_error?: string | null;
          locked_at?: string | null;
          max_attempts?: number;
          reason?: string;
          run_after?: string;
          status?: string;
          tenant_id: string;
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          completed_at?: string | null;
          created_at?: string;
          history_id?: string | null;
          id?: string;
          integration_id?: string;
          kind?: string;
          last_error?: string | null;
          locked_at?: string | null;
          max_attempts?: number;
          reason?: string;
          run_after?: string;
          status?: string;
          tenant_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "email_sync_jobs_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      impersonation_sessions: {
        Row: {
          id: string;
          auth_session_id: string;
          request_id: string;
          tenant_id: string;
          target_user_id: string;
          platform_admin_id: string;
          platform_admin_email: string;
          started_at: string;
          expires_at: string;
          ended_at: string | null;
          end_reason: string | null;
        };
        Insert: {
          id?: string;
          auth_session_id: string;
          request_id: string;
          tenant_id: string;
          target_user_id: string;
          platform_admin_id: string;
          platform_admin_email: string;
          started_at?: string;
          expires_at: string;
          ended_at?: string | null;
          end_reason?: string | null;
        };
        Update: {
          id?: string;
          auth_session_id?: string;
          request_id?: string;
          tenant_id?: string;
          target_user_id?: string;
          platform_admin_id?: string;
          platform_admin_email?: string;
          started_at?: string;
          expires_at?: string;
          ended_at?: string | null;
          end_reason?: string | null;
        };
        Relationships: [];
      };
      kb_articles: {
        Row: {
          id: string;
          tenant_id: string;
          title: string;
          body: string;
          category: string;
          status: string;
          author_id: string | null;
          updated_by: string | null;
          published_at: string | null;
          published_by: string | null;
          created_at: string;
          updated_at: string;
          search: unknown;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          title: string;
          body?: string;
          category: string;
          status?: string;
          author_id?: string | null;
          updated_by?: string | null;
          published_at?: string | null;
          published_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          tenant_id?: string;
          title?: string;
          body?: string;
          category?: string;
          status?: string;
          author_id?: string | null;
          updated_by?: string | null;
          published_at?: string | null;
          published_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      kb_categories: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          name: string;
          position: number;
          tenant_id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description?: string;
          id?: string;
          name: string;
          position?: number;
          tenant_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          name?: string;
          position?: number;
          tenant_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      invoices: {
        Row: {
          amount: number;
          amount_paid: number | null;
          amount_refunded: number;
          balance_due: number | null;
          billing_email: string | null;
          created_at: string | null;
          currency: string;
          email_sent_at: string | null;
          id: string;
          invoice_number: string | null;
          invoice_type: string | null;
          next_billing_amount: number | null;
          next_billing_date: string | null;
          paid_at: string | null;
          payment_method: string | null;
          paypal_event_id: string | null;
          paypal_subscription_id: string | null;
          paypal_txn_id: string | null;
          period_end: string;
          period_start: string;
          plan_name: string | null;
          seats: number | null;
          status: Database["public"]["Enums"]["invoice_status"];
          storage_path: string | null;
          subscription_id: string | null;
          subtotal: number | null;
          tax: number | null;
          tenant_id: string;
          updated_at: string | null;
        };
        Insert: {
          amount: number;
          amount_paid?: number | null;
          amount_refunded?: number;
          balance_due?: number | null;
          billing_email?: string | null;
          created_at?: string | null;
          currency?: string;
          email_sent_at?: string | null;
          id?: string;
          invoice_number?: string | null;
          invoice_type?: string | null;
          next_billing_amount?: number | null;
          next_billing_date?: string | null;
          paid_at?: string | null;
          payment_method?: string | null;
          paypal_event_id?: string | null;
          paypal_subscription_id?: string | null;
          paypal_txn_id?: string | null;
          period_end: string;
          period_start: string;
          plan_name?: string | null;
          seats?: number | null;
          status: Database["public"]["Enums"]["invoice_status"];
          storage_path?: string | null;
          subscription_id?: string | null;
          subtotal?: number | null;
          tax?: number | null;
          tenant_id: string;
          updated_at?: string | null;
        };
        Update: {
          amount?: number;
          amount_paid?: number | null;
          amount_refunded?: number;
          balance_due?: number | null;
          billing_email?: string | null;
          created_at?: string | null;
          currency?: string;
          email_sent_at?: string | null;
          id?: string;
          invoice_number?: string | null;
          invoice_type?: string | null;
          next_billing_amount?: number | null;
          next_billing_date?: string | null;
          paid_at?: string | null;
          payment_method?: string | null;
          paypal_event_id?: string | null;
          paypal_subscription_id?: string | null;
          paypal_txn_id?: string | null;
          period_end?: string;
          period_start?: string;
          plan_name?: string | null;
          seats?: number | null;
          status?: Database["public"]["Enums"]["invoice_status"];
          storage_path?: string | null;
          subscription_id?: string | null;
          subtotal?: number | null;
          tax?: number | null;
          tenant_id?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "invoices_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "subscriptions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoices_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      memberships: {
        Row: {
          created_at: string;
          disabled_at: string | null;
          id: string;
          invited_by: string | null;
          is_primary: boolean;
          joined_at: string | null;
          role: string;
          role_id: string;
          status: Database["public"]["Enums"]["membership_status"];
          tenant_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          disabled_at?: string | null;
          id?: string;
          invited_by?: string | null;
          is_primary?: boolean;
          joined_at?: string | null;
          role: string;
          // NOT NULL, but filled from `role` by the apply_membership_role trigger.
          role_id?: string;
          status?: Database["public"]["Enums"]["membership_status"];
          tenant_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          disabled_at?: string | null;
          id?: string;
          invited_by?: string | null;
          is_primary?: boolean;
          joined_at?: string | null;
          role?: string;
          role_id?: string;
          status?: Database["public"]["Enums"]["membership_status"];
          tenant_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "memberships_role_id_fkey";
            columns: ["role_id"];
            isOneToOne: false;
            referencedRelation: "roles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "memberships_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "memberships_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "memberships_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_prefs: {
        Row: {
          channel_json: Json;
          created_at: string | null;
          id: string;
          tenant_id: string;
          updated_at: string | null;
          user_id: string;
        };
        Insert: {
          channel_json?: Json;
          created_at?: string | null;
          id?: string;
          tenant_id: string;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          channel_json?: Json;
          created_at?: string | null;
          id?: string;
          tenant_id?: string;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_prefs_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_prefs_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          created_at: string;
          id: string;
          payload_json: Json;
          read_at: string | null;
          tenant_id: string;
          type: Database["public"]["Enums"]["notification_type"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          payload_json?: Json;
          read_at?: string | null;
          tenant_id: string;
          type: Database["public"]["Enums"]["notification_type"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          payload_json?: Json;
          read_at?: string | null;
          tenant_id?: string;
          type?: Database["public"]["Enums"]["notification_type"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_methods: {
        Row: {
          card_bin: string | null;
          card_brand: string | null;
          card_country: string | null;
          card_expiry_month: number | null;
          card_expiry_year: number | null;
          card_issuer: string | null;
          card_last4: string | null;
          created_at: string | null;
          id: string;
          is_default: boolean;
          payment_source_type: string;
          paypal_customer_id: string | null;
          paypal_email: string | null;
          paypal_payer_country: string | null;
          paypal_payer_name: string | null;
          paypal_payment_token_id: string | null;
          status: string;
          subscription_id: string | null;
          tenant_id: string;
          updated_at: string | null;
        };
        Insert: {
          card_bin?: string | null;
          card_brand?: string | null;
          card_country?: string | null;
          card_expiry_month?: number | null;
          card_expiry_year?: number | null;
          card_issuer?: string | null;
          card_last4?: string | null;
          created_at?: string | null;
          id?: string;
          is_default?: boolean;
          payment_source_type?: string;
          paypal_customer_id?: string | null;
          paypal_email?: string | null;
          paypal_payer_country?: string | null;
          paypal_payer_name?: string | null;
          paypal_payment_token_id?: string | null;
          status?: string;
          subscription_id?: string | null;
          tenant_id: string;
          updated_at?: string | null;
        };
        Update: {
          card_bin?: string | null;
          card_brand?: string | null;
          card_country?: string | null;
          card_expiry_month?: number | null;
          card_expiry_year?: number | null;
          card_issuer?: string | null;
          card_last4?: string | null;
          created_at?: string | null;
          id?: string;
          is_default?: boolean;
          payment_source_type?: string;
          paypal_customer_id?: string | null;
          paypal_email?: string | null;
          paypal_payer_country?: string | null;
          paypal_payer_name?: string | null;
          paypal_payment_token_id?: string | null;
          status?: string;
          subscription_id?: string | null;
          tenant_id?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payment_methods_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "subscriptions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_methods_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_settings: {
        Row: {
          payment_grace_days: number;
          allow_signups: boolean;
          block_on_payment_failure: boolean;
          id: boolean;
          maintenance_mode: boolean;
          platform_name: string;
          support_email: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          payment_grace_days?: number;
          allow_signups?: boolean;
          block_on_payment_failure?: boolean;
          id?: boolean;
          maintenance_mode?: boolean;
          platform_name?: string;
          support_email?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          payment_grace_days?: number;
          allow_signups?: boolean;
          block_on_payment_failure?: boolean;
          id?: boolean;
          maintenance_mode?: boolean;
          platform_name?: string;
          support_email?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      plans: {
        Row: {
          paypal_product_id: string | null;
          code: string;
          created_at: string;
          description: string | null;
          features_json: Json;
          id: string;
          is_active: boolean;
          name: string;
          billing_interval: string;
          price_amount: number;
          price_month: number;
          tier: string;
          seat_limit: number;
          sort_order: number;
          storage_limit_mb: number | null;
          ticket_limit: number | null;
          updated_at: string;
        };
        Insert: {
          paypal_product_id?: string | null;
          code: string;
          created_at?: string;
          description?: string | null;
          features_json?: Json;
          id?: string;
          is_active?: boolean;
          name: string;
          billing_interval?: string;
          price_amount?: number;
          price_month?: never;
          tier: string;
          seat_limit: number;
          sort_order?: number;
          storage_limit_mb?: number | null;
          ticket_limit?: number | null;
          updated_at?: string;
        };
        Update: {
          paypal_product_id?: string | null;
          code?: string;
          created_at?: string;
          description?: string | null;
          features_json?: Json;
          id?: string;
          is_active?: boolean;
          name?: string;
          billing_interval?: string;
          price_amount?: number;
          price_month?: never;
          tier?: string;
          seat_limit?: number;
          sort_order?: number;
          storage_limit_mb?: number | null;
          ticket_limit?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      refunds: {
        Row: {
          actor_id: string | null;
          amount: number;
          created_at: string;
          currency: string;
          ended_access: boolean;
          failure_reason: string | null;
          id: string;
          invoice_id: string;
          paypal_refund_id: string | null;
          paypal_txn_id: string;
          reason: string | null;
          source: string;
          status: string;
          tenant_id: string;
          updated_at: string;
        };
        Insert: {
          actor_id?: string | null;
          amount: number;
          created_at?: string;
          currency?: string;
          ended_access?: boolean;
          failure_reason?: string | null;
          id?: string;
          invoice_id: string;
          paypal_refund_id?: string | null;
          paypal_txn_id: string;
          reason?: string | null;
          source?: string;
          status?: string;
          tenant_id: string;
          updated_at?: string;
        };
        Update: {
          actor_id?: string | null;
          amount?: number;
          created_at?: string;
          currency?: string;
          ended_access?: boolean;
          failure_reason?: string | null;
          id?: string;
          invoice_id?: string;
          paypal_refund_id?: string | null;
          paypal_txn_id?: string;
          reason?: string | null;
          source?: string;
          status?: string;
          tenant_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "refunds_invoice_id_fkey";
            columns: ["tenant_id", "invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["tenant_id", "id"];
          },
          {
            foreignKeyName: "refunds_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      roles: {
        Row: {
          base_role: string;
          created_at: string;
          created_by: string | null;
          description: string;
          id: string;
          is_system: boolean;
          key: string;
          name: string;
          sort_order: number;
          status: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          base_role: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          is_system?: boolean;
          key: string;
          name: string;
          sort_order?: number;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          base_role?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          is_system?: boolean;
          key?: string;
          name?: string;
          sort_order?: number;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      saved_view_user_preferences: {
        Row: {
          created_at: string;
          id: string;
          is_pinned: boolean;
          order_position: number;
          saved_view_id: string;
          tenant_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          is_pinned?: boolean;
          order_position?: number;
          saved_view_id: string;
          tenant_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_pinned?: boolean;
          order_position?: number;
          saved_view_id?: string;
          tenant_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "saved_view_user_preferences_view_fk";
            columns: ["saved_view_id", "tenant_id"];
            isOneToOne: false;
            referencedRelation: "saved_views";
            referencedColumns: ["id", "tenant_id"];
          },
          {
            foreignKeyName: "saved_view_user_preferences_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "saved_view_user_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      saved_views: {
        Row: {
          created_at: string;
          filter_json: Json;
          id: string;
          is_shared: boolean;
          is_system: boolean;
          name: string;
          owner_user_id: string | null;
          system_key: string | null;
          tenant_id: string;
          updated_at: string;
          visibility_roles: string[];
        };
        Insert: {
          created_at?: string;
          filter_json?: Json;
          id?: string;
          is_shared?: boolean;
          is_system?: boolean;
          name: string;
          owner_user_id?: string | null;
          system_key?: string | null;
          tenant_id: string;
          updated_at?: string;
          visibility_roles?: string[];
        };
        Update: {
          created_at?: string;
          filter_json?: Json;
          id?: string;
          is_shared?: boolean;
          is_system?: boolean;
          name?: string;
          owner_user_id?: string | null;
          system_key?: string | null;
          tenant_id?: string;
          updated_at?: string;
          visibility_roles?: string[];
        };
        Relationships: [
          {
            foreignKeyName: "saved_views_owner_user_id_fkey";
            columns: ["owner_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "saved_views_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      sla_events: {
        Row: {
          breached_at: string | null;
          breach_notified_at: string | null;
          business_hours_id: string | null;
          completed_at: string | null;
          created_at: string;
          due_at: string;
          id: string;
          paused_at: string | null;
          remaining_secs: number | null;
          started_at: string;
          status: Database["public"]["Enums"]["sla_event_status"];
          target_mins: number | null;
          tenant_id: string;
          ticket_id: string;
          type: Database["public"]["Enums"]["sla_event_type"];
          updated_at: string;
          warned_at: string | null;
        };
        Insert: {
          breached_at?: string | null;
          breach_notified_at?: string | null;
          business_hours_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          due_at: string;
          id?: string;
          paused_at?: string | null;
          remaining_secs?: number | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["sla_event_status"];
          target_mins?: number | null;
          tenant_id: string;
          ticket_id: string;
          type: Database["public"]["Enums"]["sla_event_type"];
          updated_at?: string;
          warned_at?: string | null;
        };
        Update: {
          breached_at?: string | null;
          breach_notified_at?: string | null;
          business_hours_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          due_at?: string;
          id?: string;
          paused_at?: string | null;
          remaining_secs?: number | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["sla_event_status"];
          target_mins?: number | null;
          tenant_id?: string;
          ticket_id?: string;
          type?: Database["public"]["Enums"]["sla_event_type"];
          updated_at?: string;
          warned_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "sla_events_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sla_events_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      sla_policies: {
        Row: {
          applies_to: string;
          business_hours_id: string | null;
          created_at: string;
          description: string;
          escalate_on_breach: boolean;
          escalate_to_role: string;
          id: string;
          is_default: boolean;
          name: string;
          notify_before_breach: boolean;
          notify_before_mins: number;
          status: Database["public"]["Enums"]["sla_policy_status"];
          tenant_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          applies_to?: string;
          business_hours_id?: string | null;
          created_at?: string;
          description?: string;
          escalate_on_breach?: boolean;
          escalate_to_role?: string;
          id?: string;
          is_default?: boolean;
          name: string;
          notify_before_breach?: boolean;
          notify_before_mins?: number;
          status?: Database["public"]["Enums"]["sla_policy_status"];
          tenant_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          applies_to?: string;
          business_hours_id?: string | null;
          created_at?: string;
          description?: string;
          escalate_on_breach?: boolean;
          escalate_to_role?: string;
          id?: string;
          is_default?: boolean;
          name?: string;
          notify_before_breach?: boolean;
          notify_before_mins?: number;
          status?: Database["public"]["Enums"]["sla_policy_status"];
          tenant_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "sla_policies_business_hours_id_fkey";
            columns: ["business_hours_id"];
            isOneToOne: false;
            referencedRelation: "business_hours";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sla_policies_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sla_policies_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      sla_policy_customers: {
        Row: {
          created_at: string;
          customer_id: string;
          policy_id: string;
          tenant_id: string;
        };
        Insert: {
          created_at?: string;
          customer_id: string;
          policy_id: string;
          tenant_id: string;
        };
        Update: {
          created_at?: string;
          customer_id?: string;
          policy_id?: string;
          tenant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sla_policy_customers_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sla_policy_customers_policy_id_fkey";
            columns: ["policy_id"];
            isOneToOne: false;
            referencedRelation: "sla_policies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sla_policy_customers_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      sla_policy_targets: {
        Row: {
          created_at: string;
          first_response_business: boolean;
          first_response_mins: number;
          first_response_unit: string;
          id: string;
          policy_id: string;
          priority_scope: Database["public"]["Enums"]["ticket_priority"];
          resolution_business: boolean;
          resolution_mins: number;
          resolution_unit: string;
          tenant_id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          first_response_business?: boolean;
          first_response_mins: number;
          first_response_unit?: string;
          id?: string;
          policy_id: string;
          priority_scope: Database["public"]["Enums"]["ticket_priority"];
          resolution_business?: boolean;
          resolution_mins: number;
          resolution_unit?: string;
          tenant_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          first_response_business?: boolean;
          first_response_mins?: number;
          first_response_unit?: string;
          id?: string;
          policy_id?: string;
          priority_scope?: Database["public"]["Enums"]["ticket_priority"];
          resolution_business?: boolean;
          resolution_mins?: number;
          resolution_unit?: string;
          tenant_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sla_policy_targets_policy_id_fkey";
            columns: ["policy_id"];
            isOneToOne: false;
            referencedRelation: "sla_policies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sla_policy_targets_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      subscription_cancellation_reasons: {
        Row: {
          created_at: string;
          id: string;
          reason: string;
          subscription_id: string | null;
          tenant_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          reason: string;
          subscription_id?: string | null;
          tenant_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          reason?: string;
          subscription_id?: string | null;
          tenant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscription_cancellation_reasons_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "subscriptions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscription_cancellation_reasons_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean;
          cancellation_source: string | null;
          cancelled_at: string | null;
          created_at: string | null;
          current_period_end: string | null;
          current_period_start: string | null;
          grace_period_ends_at: string | null;
          id: string;
          last_payment_failure_at: string | null;
          next_plan_effective_at: string | null;
          next_plan_id: string | null;
          payment_failure_count: number;
          payment_method_id: string | null;
          payment_status: string | null;
          paypal_status: string | null;
          paypal_subscription_id: string | null;
          pending_order_id: string | null;
          pending_paypal_subscription_id: string | null;
          pending_plan_id: string | null;
          pending_started_at: string | null;
          renewal_reminder_sent_for: string | null;
          plan_id: string;
          seats: number;
          status: Database["public"]["Enums"]["subscription_status"];
          tenant_id: string;
          updated_at: string | null;
        };
        Insert: {
          cancel_at_period_end?: boolean;
          cancellation_source?: string | null;
          cancelled_at?: string | null;
          created_at?: string | null;
          current_period_end?: string | null;
          current_period_start?: string | null;
          grace_period_ends_at?: string | null;
          id?: string;
          last_payment_failure_at?: string | null;
          next_plan_effective_at?: string | null;
          next_plan_id?: string | null;
          payment_failure_count?: number;
          payment_method_id?: string | null;
          payment_status?: string | null;
          paypal_status?: string | null;
          paypal_subscription_id?: string | null;
          pending_order_id?: string | null;
          pending_paypal_subscription_id?: string | null;
          pending_plan_id?: string | null;
          pending_started_at?: string | null;
          renewal_reminder_sent_for?: string | null;
          plan_id: string;
          seats?: number;
          status: Database["public"]["Enums"]["subscription_status"];
          tenant_id: string;
          updated_at?: string | null;
        };
        Update: {
          cancel_at_period_end?: boolean;
          cancellation_source?: string | null;
          cancelled_at?: string | null;
          created_at?: string | null;
          current_period_end?: string | null;
          current_period_start?: string | null;
          grace_period_ends_at?: string | null;
          id?: string;
          last_payment_failure_at?: string | null;
          next_plan_effective_at?: string | null;
          next_plan_id?: string | null;
          payment_failure_count?: number;
          payment_method_id?: string | null;
          payment_status?: string | null;
          paypal_status?: string | null;
          paypal_subscription_id?: string | null;
          pending_order_id?: string | null;
          pending_paypal_subscription_id?: string | null;
          pending_plan_id?: string | null;
          pending_started_at?: string | null;
          renewal_reminder_sent_for?: string | null;
          plan_id?: string;
          seats?: number;
          status?: Database["public"]["Enums"]["subscription_status"];
          tenant_id?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "subscriptions_next_plan_id_fkey";
            columns: ["next_plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscriptions_payment_method_id_fkey";
            columns: ["payment_method_id"];
            isOneToOne: false;
            referencedRelation: "payment_methods";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscriptions_pending_plan_id_fkey";
            columns: ["pending_plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscriptions_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: true;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      support_request_messages: {
        Row: {
          author_id: string | null;
          author_name: string;
          author_type: string;
          body: string;
          created_at: string;
          id: string;
          request_id: string;
        };
        Insert: {
          author_id?: string | null;
          author_name: string;
          author_type: string;
          body: string;
          created_at?: string;
          id?: string;
          request_id: string;
        };
        Update: {
          author_id?: string | null;
          author_name?: string;
          author_type?: string;
          body?: string;
          created_at?: string;
          id?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_request_messages_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "support_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      support_requests: {
        Row: {
          access_granted_by: string | null;
          access_expires_at: string | null;
          access_granted_at: string | null;
          allow_workspace_access: boolean;
          created_at: string;
          created_by: string | null;
          description: string;
          id: string;
          number: number;
          resolved_at: string | null;
          status: string;
          subject: string;
          tenant_id: string;
          updated_at: string;
        };
        Insert: {
          access_granted_by?: string | null;
          access_expires_at?: string | null;
          access_granted_at?: string | null;
          allow_workspace_access?: boolean;
          created_at?: string;
          created_by?: string | null;
          description: string;
          id?: string;
          number?: never;
          resolved_at?: string | null;
          status?: string;
          subject: string;
          tenant_id: string;
          updated_at?: string;
        };
        Update: {
          access_granted_by?: string | null;
          access_expires_at?: string | null;
          access_granted_at?: string | null;
          allow_workspace_access?: boolean;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          number?: never;
          resolved_at?: string | null;
          status?: string;
          subject?: string;
          tenant_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_requests_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_requests_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      tags: {
        Row: {
          color: string | null;
          created_at: string;
          id: string;
          name: string;
          tenant_id: string;
          updated_at: string;
        };
        Insert: {
          color?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          tenant_id: string;
          updated_at?: string;
        };
        Update: {
          color?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          tenant_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tags_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      tenant_email_integrations: {
        Row: {
          access_token_encrypted: string | null;
          auto_create_customer: boolean;
          connected_by: string | null;
          connected_email: string;
          created_at: string;
          disconnected_at: string | null;
          enabled: boolean;
          granted_scopes: string | null;
          id: string;
          last_error: string | null;
          last_error_at: string | null;
          last_sync_at: string | null;
          provider: string;
          provider_history_id: string | null;
          receiving_email: string;
          refresh_token_encrypted: string | null;
          status: string;
          sync_lease_owner: string | null;
          sync_lease_until: string | null;
          tenant_id: string;
          token_expires_at: string | null;
          updated_at: string;
          watch_expiration: string | null;
        };
        Insert: {
          access_token_encrypted?: string | null;
          auto_create_customer?: boolean;
          connected_by?: string | null;
          connected_email: string;
          created_at?: string;
          disconnected_at?: string | null;
          enabled?: boolean;
          granted_scopes?: string | null;
          id?: string;
          last_error?: string | null;
          last_error_at?: string | null;
          last_sync_at?: string | null;
          provider: string;
          provider_history_id?: string | null;
          receiving_email: string;
          refresh_token_encrypted?: string | null;
          status?: string;
          sync_lease_owner?: string | null;
          sync_lease_until?: string | null;
          tenant_id: string;
          token_expires_at?: string | null;
          updated_at?: string;
          watch_expiration?: string | null;
        };
        Update: {
          access_token_encrypted?: string | null;
          auto_create_customer?: boolean;
          connected_by?: string | null;
          connected_email?: string;
          created_at?: string;
          disconnected_at?: string | null;
          enabled?: boolean;
          granted_scopes?: string | null;
          id?: string;
          last_error?: string | null;
          last_error_at?: string | null;
          last_sync_at?: string | null;
          provider?: string;
          provider_history_id?: string | null;
          receiving_email?: string;
          refresh_token_encrypted?: string | null;
          status?: string;
          sync_lease_owner?: string | null;
          sync_lease_until?: string | null;
          tenant_id?: string;
          token_expires_at?: string | null;
          updated_at?: string;
          watch_expiration?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tenant_email_integrations_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tenant_email_integrations_connected_by_fkey";
            columns: ["connected_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      tenants: {
        Row: {
          delete_reason: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
          auto_close_after_days: number;
          block_reason: string | null;
          block_source: string | null;
          blocked_at: string | null;
          branding_json: Json;
          locale: string;
          time_zone: string;
          created_at: string;
          id: string;
          name: string;
          plan_id: string;
          slug: string;
          status: Database["public"]["Enums"]["tenant_status"];
          updated_at: string;
        };
        Insert: {
          delete_reason?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          block_reason?: string | null;
          block_source?: string | null;
          blocked_at?: string | null;
          auto_close_after_days?: number;
          branding_json?: Json;
          locale?: string;
          time_zone?: string;
          created_at?: string;
          id?: string;
          name: string;
          plan_id: string;
          slug: string;
          status?: Database["public"]["Enums"]["tenant_status"];
          updated_at?: string;
        };
        Update: {
          delete_reason?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          block_reason?: string | null;
          block_source?: string | null;
          blocked_at?: string | null;
          auto_close_after_days?: number;
          branding_json?: Json;
          locale?: string;
          time_zone?: string;
          created_at?: string;
          id?: string;
          name?: string;
          plan_id?: string;
          slug?: string;
          status?: Database["public"]["Enums"]["tenant_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tenants_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_messages: {
        Row: {
          author_id: string;
          author_type: Database["public"]["Enums"]["author_type"];
          body: string;
          created_at: string;
          edited_at: string | null;
          email_in_reply_to: string | null;
          email_message_id: string | null;
          email_references: string | null;
          id: string;
          is_edited: boolean;
          source: string;
          tenant_id: string;
          ticket_id: string;
          updated_at: string;
          visibility: Database["public"]["Enums"]["message_visibility"];
        };
        Insert: {
          author_id: string;
          author_type: Database["public"]["Enums"]["author_type"];
          body: string;
          created_at?: string;
          edited_at?: string | null;
          email_in_reply_to?: string | null;
          email_message_id?: string | null;
          email_references?: string | null;
          id?: string;
          is_edited?: boolean;
          source?: string;
          tenant_id: string;
          ticket_id: string;
          updated_at?: string;
          visibility?: Database["public"]["Enums"]["message_visibility"];
        };
        Update: {
          author_id?: string;
          author_type?: Database["public"]["Enums"]["author_type"];
          body?: string;
          created_at?: string;
          edited_at?: string | null;
          email_in_reply_to?: string | null;
          email_message_id?: string | null;
          email_references?: string | null;
          id?: string;
          is_edited?: boolean;
          source?: string;
          tenant_id?: string;
          ticket_id?: string;
          updated_at?: string;
          visibility?: Database["public"]["Enums"]["message_visibility"];
        };
        Relationships: [
          {
            foreignKeyName: "ticket_messages_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ticket_messages_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_tags: {
        Row: {
          created_at: string;
          id: string;
          tag_id: string;
          tenant_id: string;
          ticket_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          tag_id: string;
          tenant_id: string;
          ticket_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          tag_id?: string;
          tenant_id?: string;
          ticket_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ticket_tags_tag_id_fkey";
            columns: ["tag_id"];
            isOneToOne: false;
            referencedRelation: "tags";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ticket_tags_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ticket_tags_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_ai_triage: {
        Row: {
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision: string | null;
          priority: Database["public"]["Enums"]["ticket_priority"];
          reason: string;
          tags: string[];
          tenant_id: string;
          ticket_id: string;
        };
        Insert: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision?: string | null;
          priority: Database["public"]["Enums"]["ticket_priority"];
          reason?: string;
          tags?: string[];
          tenant_id: string;
          ticket_id: string;
        };
        Update: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision?: string | null;
          priority?: Database["public"]["Enums"]["ticket_priority"];
          reason?: string;
          tags?: string[];
          tenant_id?: string;
          ticket_id?: string;
        };
        Relationships: [];
      };
      tickets: {
        Row: {
          assignee_user_id: string | null;
          closed_at: string | null;
          created_at: string;
          created_by: string | null;
          description: string;
          first_response_at: string | null;
          id: string;
          number: number;
          opened_at: string | null;
          opened_by: string | null;
          priority: Database["public"]["Enums"]["ticket_priority"];
          requester_customer_id: string;
          resolved_at: string | null;
          sla_policy_id: string | null;
          source: string;
          status: Database["public"]["Enums"]["ticket_status"];
          subject: string;
          tenant_id: string;
          updated_at: string;
        };
        Insert: {
          assignee_user_id?: string | null;
          closed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          description: string;
          first_response_at?: string | null;
          id?: string;
          number: number;
          opened_at?: string | null;
          opened_by?: string | null;
          priority?: Database["public"]["Enums"]["ticket_priority"];
          requester_customer_id: string;
          resolved_at?: string | null;
          sla_policy_id?: string | null;
          source?: string;
          status?: Database["public"]["Enums"]["ticket_status"];
          subject: string;
          tenant_id: string;
          updated_at?: string;
        };
        Update: {
          assignee_user_id?: string | null;
          closed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          first_response_at?: string | null;
          id?: string;
          number?: number;
          opened_at?: string | null;
          opened_by?: string | null;
          priority?: Database["public"]["Enums"]["ticket_priority"];
          requester_customer_id?: string;
          resolved_at?: string | null;
          sla_policy_id?: string | null;
          source?: string;
          status?: Database["public"]["Enums"]["ticket_status"];
          subject?: string;
          tenant_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tickets_assignee_user_id_fkey";
            columns: ["assignee_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_requester_customer_id_fkey";
            columns: ["requester_customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_sla_policy_id_fkey";
            columns: ["sla_policy_id"];
            isOneToOne: false;
            referencedRelation: "sla_policies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      timezones: {
        Row: {
          code: string;
          country: string | null;
          created_at: string;
          display_name: string;
          id: string;
          updated_at: string;
        };
        Insert: {
          code: string;
          country?: string | null;
          created_at?: string;
          display_name: string;
          id?: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          country?: string | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      users: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          preferred_tenant_id: string | null;
          updated_at: string;
        };
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          email: string;
          full_name: string;
          id: string;
          preferred_tenant_id?: string | null;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          preferred_tenant_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "users_preferred_tenant_id_fkey";
            columns: ["preferred_tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      kb_portal_categories: {
        Args: { p_tenant_id: string };
        Returns: {
          description: string;
          name: string;
          position: number;
        }[];
      };
      kb_portal_article: {
        Args: { p_article_id: string; p_tenant_id: string };
        Returns: {
          body: string;
          category: string;
          id: string;
          published_at: string | null;
          title: string;
          updated_at: string;
        }[];
      };
      kb_portal_articles: {
        Args: {
          p_limit?: number;
          p_query?: string | null;
          p_tenant_id: string;
        };
        Returns: {
          category: string;
          id: string;
          preview: string;
          published_at: string | null;
          title: string;
          updated_at: string;
        }[];
      };
      ai_reserve_call: {
        Args: {
          p_action: string;
          p_limit: number;
          p_since: string;
          p_tenant_id: string;
          p_ticket_id: string | null;
          p_user_id: string | null;
        };
        Returns: string | null;
      };
      email_channel_stats: {
        Args: { p_since?: string };
        Returns: Json;
      };
      email_enqueue_sync: {
        Args: {
          p_integration_id: string;
          p_history_id?: string;
          p_reason?: string;
          p_kind?: string;
        };
        Returns: string | null;
      };
      email_advance_history: {
        Args: { p_integration_id: string; p_history_id: string };
        Returns: string | null;
      };
      email_kick_worker: {
        Args: never;
        Returns: number | null;
      };
      email_retry_inbound_event: {
        Args: { p_tenant_id: string; p_event_id: string };
        Returns: boolean;
      };
      current_workspace_block: { Args: never; Returns: string | null };
      platform_analytics: { Args: { p_from: string }; Returns: Json };
      platform_db_health: { Args: never; Returns: Json };
      end_impersonation_session: {
        Args: { p_auth_session_id: string; p_reason: string };
        Returns: undefined;
      };
      impersonation_state: {
        Args: never;
        Returns: string | null;
      };
      platform_extend_trial: {
        Args: { p_days: number; p_tenant_id: string };
        Returns: string;
      };
      platform_invoice_summary: { Args: never; Returns: Json };
      platform_last_sign_ins: { Args: never; Returns: Json };
      rate_limit_hit: {
        Args: { p_key: string; p_cost: number; p_window_ms: number };
        Returns: { hits: number; reset_at: string }[];
      };
      sla_policy_ticket_counts: {
        Args: { p_tenant_id: string; p_policy_ids: string[] };
        Returns: { policy_id: string; ticket_count: number }[];
      };
      audit_log_summary: {
        Args: { p_from: string; p_to: string };
        Returns: Json;
      };
      current_tenant_has_feature: {
        Args: { p_feature: string };
        Returns: boolean;
      };
      apply_subscription_plan: {
        Args: {
          p_clear_next?: boolean;
          p_clear_paypal_subscription_id?: boolean;
          p_clear_pending?: boolean;
          p_clear_period_end?: boolean;
          p_current_period_end?: string;
          p_current_period_start?: string;
          p_expected_next_plan_id?: string;
          p_paypal_subscription_id?: string;
          p_plan_id: string;
          p_seats?: number;
          p_status?: string;
          p_tenant_id: string;
        };
        Returns: boolean;
      };
      change_ticket_priority: {
        Args: {
          p_priority: Database["public"]["Enums"]["ticket_priority"];
          p_reason?: string;
          p_ticket_id: string;
        };
        Returns: Json;
      };
      claim_email_jobs: {
        Args: { p_lease?: string; p_limit?: number };
        Returns: {
          attempts: number;
          created_at: string;
          id: string;
          kind: string;
          last_error: string | null;
          locked_at: string | null;
          max_attempts: number;
          payload: Json;
          run_after: string;
          sent_at: string | null;
          status: string;
          tenant_id: string | null;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "email_jobs";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      current_customer_id: { Args: never; Returns: string };
      current_role: { Args: never; Returns: string };
      current_tenant_id: { Args: never; Returns: string };
      current_tenant_role: { Args: never; Returns: string };
      custom_access_token_hook: { Args: { event: Json }; Returns: Json };
      generate_ticket_number: {
        Args: { p_tenant_id: string };
        Returns: number;
      };
      get_tenant_by_slug: { Args: { p_slug: string }; Returns: Json };
      home_dashboard: {
        Args: {
          p_at_risk_mins?: number;
          p_include_insights?: boolean;
          p_my_limit?: number;
        };
        Returns: Json;
      };
      is_active_membership: { Args: never; Returns: boolean };
      portal_complete_onboarding: {
        Args: { p_tenant_slug: string; p_user_id: string };
        Returns: Json;
      };
      portal_create_request: {
        Args: {
          p_description: string;
          p_email: string;
          p_full_name?: string;
          p_priority?: Database["public"]["Enums"]["ticket_priority"];
          p_subject: string;
          p_tenant_slug: string;
          p_user_id?: string;
        };
        Returns: Json;
      };
      portal_link_user: {
        Args: {
          p_full_name?: string;
          p_tenant_slug: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      portal_mark_password_prompted: {
        Args: { p_tenant_slug: string; p_user_id: string };
        Returns: Json;
      };
      portal_reopen_ticket: {
        Args: { p_ticket: string; p_user_id: string };
        Returns: number;
      };
      portal_reply_bumps_status: {
        Args: { p_ticket: string; p_user_id: string };
        Returns: number;
      };
      process_sla_breaches: { Args: never; Returns: number };
      provision_tenant: {
        Args: {
          p_day_end: string;
          p_day_start: string;
          p_email: string;
          p_full_name: string;
          p_organization_name: string;
          p_plan_id: string;
          p_portal_slug: string;
          p_sla: Json;
          p_timezone_id: string;
          p_user_id: string;
          p_working_days: Json;
        };
        Returns: {
          business_hours_id: string;
          plan_id: string;
          tenant_id: string;
          tenant_name: string;
          tenant_slug: string;
        }[];
      };
      report_first_replies: {
        Args: { p_since: string; p_tenant_id: string };
        Returns: {
          author_id: string;
          created_at: string;
          ticket_id: string;
        }[];
      };
      reports_overview: {
        Args: { p_days?: number; p_weeks?: number };
        Returns: Json;
      };
      show_limit: { Args: never; Returns: number };
      show_trgm: { Args: { "": string }; Returns: string[] };
      transfer_tenant_ownership: {
        Args: { p_new_owner_membership_id: string };
        Returns: undefined;
      };
      uuid_or_null: { Args: { p_text: string }; Returns: string };
    };
    Enums: {
      audit_action:
        | "create"
        | "update"
        | "delete"
        | "login"
        | "logout"
        | "invite"
        | "assign"
        | "role_change"
        | "export"
        | "login_failed"
        | "support_access";
      author_type: "agent" | "customer" | "system";
      customer_status: "active" | "blocked";
      invoice_status:
        "pending" | "paid" | "failed" | "refunded" | "partially_refunded";
      membership_status: "invited" | "active" | "disabled";
      message_visibility: "public" | "internal";
      notification_type:
        | "ticket_assigned"
        | "ticket_created"
        | "ticket_updated"
        | "ticket_closed"
        | "mention"
        | "billing"
        | "system"
        | "sla_breach"
        | "sla_warning"
        | "ticket_reopened";
      sla_event_status: "pending" | "completed" | "breached";
      sla_event_type: "first_response" | "resolution";
      sla_policy_status: "active" | "paused" | "draft";
      subscription_status:
        "trialing" | "active" | "past_due" | "cancelled" | "expired";
      tenant_status: "active" | "suspended" | "cancelled";
      ticket_priority: "low" | "normal" | "high" | "urgent";
      ticket_status:
        "new" | "open" | "pending" | "on_hold" | "resolved" | "closed";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      audit_action: [
        "create",
        "update",
        "delete",
        "login",
        "logout",
        "invite",
        "assign",
        "role_change",
        "export",
        "login_failed",
        "support_access",
      ],
      author_type: ["agent", "customer", "system"],
      customer_status: ["active", "blocked"],
      invoice_status: [
        "pending",
        "paid",
        "failed",
        "refunded",
        "partially_refunded",
      ],
      membership_status: ["invited", "active", "disabled"],
      message_visibility: ["public", "internal"],
      notification_type: [
        "ticket_assigned",
        "ticket_created",
        "ticket_updated",
        "ticket_closed",
        "mention",
        "billing",
        "system",
        "sla_breach",
        "sla_warning",
        "ticket_reopened",
      ],
      sla_event_status: ["pending", "completed", "breached"],
      sla_event_type: ["first_response", "resolution"],
      sla_policy_status: ["active", "paused", "draft"],
      subscription_status: [
        "trialing",
        "active",
        "past_due",
        "cancelled",
        "expired",
      ],
      tenant_status: ["active", "suspended", "cancelled"],
      ticket_priority: ["low", "normal", "high", "urgent"],
      ticket_status: [
        "new",
        "open",
        "pending",
        "on_hold",
        "resolved",
        "closed",
      ],
    },
  },
} as const;
