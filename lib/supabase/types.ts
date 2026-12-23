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
      account_standing: {
        Row: {
          appeal_received_at: string | null
          appeal_until: string
          lifted_at: string | null
          lifted_by: string | null
          note: string
          queue_item_id: string | null
          reason_code: string
          set_at: string
          set_by: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appeal_received_at?: string | null
          appeal_until: string
          lifted_at?: string | null
          lifted_by?: string | null
          note: string
          queue_item_id?: string | null
          reason_code: string
          set_at?: string
          set_by?: string | null
          status: string
          user_id: string
        }
        Update: {
          appeal_received_at?: string | null
          appeal_until?: string
          lifted_at?: string | null
          lifted_by?: string | null
          note?: string
          queue_item_id?: string | null
          reason_code?: string
          set_at?: string
          set_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_standing_queue_item_id_fkey"
            columns: ["queue_item_id"]
            isOneToOne: false
            referencedRelation: "moderation_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_audit_log: {
        Row: {
          action: string
          admin_user_id: string | null
          after_state: Json | null
          before_state: Json | null
          created_at: string
          id: string
          ip_address: string | null
          target_id: string | null
          target_table: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_user_id?: string | null
          after_state?: Json | null
          before_state?: Json | null
          created_at?: string
          id?: string
          ip_address?: string | null
          target_id?: string | null
          target_table: string
          user_agent?: string | null
        }
        Update: {
          action?: string
          admin_user_id?: string | null
          after_state?: Json | null
          before_state?: Json | null
          created_at?: string
          id?: string
          ip_address?: string | null
          target_id?: string | null
          target_table?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      ai_generation_requests: {
        Row: {
          agent_type: string
          created_at: string
          created_by: string | null
          error_message: string | null
          id: string
          listing_id: string | null
          model: string | null
          prompt_version: string | null
          provider: string
          request_tokens: number | null
          response_tokens: number | null
          status: string
          suggestion_id: string | null
        }
        ComputedFields: never
        Insert: {
          agent_type: string
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          id?: string
          listing_id?: string | null
          model?: string | null
          prompt_version?: string | null
          provider?: string
          request_tokens?: number | null
          response_tokens?: number | null
          status?: string
          suggestion_id?: string | null
        }
        Update: {
          agent_type?: string
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          id?: string
          listing_id?: string | null
          model?: string | null
          prompt_version?: string | null
          provider?: string
          request_tokens?: number | null
          response_tokens?: number | null
          status?: string
          suggestion_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_generation_requests_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_generation_requests_suggestion_id_fkey"
            columns: ["suggestion_id"]
            isOneToOne: false
            referencedRelation: "ai_suggestions"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_suggestions: {
        Row: {
          agent_type: string
          applied_at: string | null
          created_at: string
          id: string
          listing_id: string
          metadata: NonNullable<Json>
          prompt_version: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          suggestion_text: string
          suggestion_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_type: string
          applied_at?: string | null
          created_at?: string
          id?: string
          listing_id: string
          metadata?: NonNullable<Json>
          prompt_version?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          suggestion_text: string
          suggestion_type: string
          updated_at?: string
        }
        Update: {
          agent_type?: string
          applied_at?: string | null
          created_at?: string
          id?: string
          listing_id?: string
          metadata?: NonNullable<Json>
          prompt_version?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          suggestion_text?: string
          suggestion_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_suggestions_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_events: {
        Row: {
          created_at: string
          entity_id: string | null
          entity_type: string | null
          event_name: string
          id: string
          ip_address: string | null
          properties: NonNullable<Json>
          referrer: string | null
          session_id: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          event_name: string
          id?: string
          ip_address?: string | null
          properties?: NonNullable<Json>
          referrer?: string | null
          session_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          event_name?: string
          id?: string
          ip_address?: string | null
          properties?: NonNullable<Json>
          referrer?: string | null
          session_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      analytics_job_log: {
        Row: {
          created_at: string
          duration_ms: number | null
          errors: number
          id: string
          listings_processed: number
          notes: string | null
          run_date: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_ms?: number | null
          errors?: number
          id?: string
          listings_processed?: number
          notes?: string | null
          run_date: string
          status: string
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          errors?: number
          id?: string
          listings_processed?: number
          notes?: string | null
          run_date?: string
          status?: string
        }
        Relationships: []
      }
      attribute_groups: {
        Row: {
          applies_to: string[]
          created_at: string
          description: string | null
          display_order: number
          icon: string | null
          id: string
          input_type: string
          is_active: boolean
          is_filterable: boolean
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applies_to?: string[]
          created_at?: string
          description?: string | null
          display_order?: number
          icon?: string | null
          id?: string
          input_type?: string
          is_active?: boolean
          is_filterable?: boolean
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          applies_to?: string[]
          created_at?: string
          description?: string | null
          display_order?: number
          icon?: string | null
          id?: string
          input_type?: string
          is_active?: boolean
          is_filterable?: boolean
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      attribute_values: {
        Row: {
          created_at: string
          display_order: number
          group_id: string
          icon: string | null
          id: string
          is_active: boolean
          name: string
          slug: string
          updated_at: string
          usage_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          group_id: string
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
          slug: string
          updated_at?: string
          usage_count?: number
        }
        Update: {
          created_at?: string
          display_order?: number
          group_id?: string
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          updated_at?: string
          usage_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "attribute_values_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "attribute_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_requests: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          note: string | null
          owner_reply: string | null
          party_size: number | null
          requested_date: string | null
          requester_email: string
          requester_name: string
          requester_phone: string | null
          requester_user_id: string | null
          responded_at: string | null
          service_id: string | null
          status: string
          time_window: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          note?: string | null
          owner_reply?: string | null
          party_size?: number | null
          requested_date?: string | null
          requester_email: string
          requester_name: string
          requester_phone?: string | null
          requester_user_id?: string | null
          responded_at?: string | null
          service_id?: string | null
          status?: string
          time_window?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          note?: string | null
          owner_reply?: string | null
          party_size?: number | null
          requested_date?: string | null
          requester_email?: string
          requester_name?: string
          requester_phone?: string | null
          requester_user_id?: string | null
          responded_at?: string | null
          service_id?: string | null
          status?: string
          time_window?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_requests_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      business_invite_sends: {
        Row: {
          business_name: string
          city: string | null
          created_at: string
          email_count: number
          emailed_at: string | null
          id: string
          normalized_name: string
          opted_out: boolean
          opted_out_at: string | null
          sent_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_name: string
          city?: string | null
          created_at?: string
          email_count?: number
          emailed_at?: string | null
          id?: string
          normalized_name: string
          opted_out?: boolean
          opted_out_at?: string | null
          sent_by?: string | null
          updated_at?: string
        }
        Update: {
          business_name?: string
          city?: string | null
          created_at?: string
          email_count?: number
          emailed_at?: string | null
          id?: string
          normalized_name?: string
          opted_out?: boolean
          opted_out_at?: string | null
          sent_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          added_at: string
          cart_id: string
          id: string
          quantity: number
          saved_for_later: boolean
          updated_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          cart_id: string
          id?: string
          quantity: number
          saved_for_later?: boolean
          updated_at?: string
          variant_id: string
        }
        Update: {
          added_at?: string
          cart_id?: string
          id?: string
          quantity?: number
          saved_for_later?: boolean
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_cart_id_fkey"
            columns: ["cart_id"]
            isOneToOne: false
            referencedRelation: "carts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      carts: {
        Row: {
          created_at: string
          id: string
          profile_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          profile_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          profile_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "carts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          allowed_levels: string[]
          created_at: string
          default_level: string
          description: string | null
          display_order: number
          icon: string | null
          id: string
          is_active: boolean
          name: string
          parent_id: string | null
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed_levels?: string[]
          created_at?: string
          default_level?: string
          description?: string | null
          display_order?: number
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
          parent_id?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          allowed_levels?: string[]
          created_at?: string
          default_level?: string
          description?: string | null
          display_order?: number
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
          parent_id?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      category_requests: {
        Row: {
          created_at: string
          created_category_id: string | null
          id: string
          listing_id: string
          owner_words: string
          parent_category_id: string | null
          proposed_name: string
          requested_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_category_id?: string | null
          id?: string
          listing_id: string
          owner_words: string
          parent_category_id?: string | null
          proposed_name: string
          requested_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_category_id?: string | null
          id?: string
          listing_id?: string
          owner_words?: string
          parent_category_id?: string | null
          proposed_name?: string
          requested_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "category_requests_created_category_id_fkey"
            columns: ["created_category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "category_requests_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "category_requests_parent_category_id_fkey"
            columns: ["parent_category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      cities: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          latitude: number
          launch_phase: string
          longitude: number
          metro_area: string | null
          name: string
          population: number | null
          slug: string
          state_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          latitude: number
          launch_phase?: string
          longitude: number
          metro_area?: string | null
          name: string
          population?: number | null
          slug: string
          state_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          latitude?: number
          launch_phase?: string
          longitude?: number
          metro_area?: string | null
          name?: string
          population?: number | null
          slug?: string
          state_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cities_state_id_fkey"
            columns: ["state_id"]
            isOneToOne: false
            referencedRelation: "states"
            referencedColumns: ["id"]
          },
        ]
      }
      claims: {
        Row: {
          claimant_user_id: string | null
          created_at: string
          id: string
          listing_id: string
          notes: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          role_at_business: string | null
          status: string
          submitted_at: string
          updated_at: string
          verification_doc_paths: string[] | null
          verification_email: string | null
          verification_phone: string | null
        }
        ComputedFields: never
        Insert: {
          claimant_user_id?: string | null
          created_at?: string
          id?: string
          listing_id: string
          notes?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          role_at_business?: string | null
          status?: string
          submitted_at?: string
          updated_at?: string
          verification_doc_paths?: string[] | null
          verification_email?: string | null
          verification_phone?: string | null
        }
        Update: {
          claimant_user_id?: string | null
          created_at?: string
          id?: string
          listing_id?: string
          notes?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          role_at_business?: string | null
          status?: string
          submitted_at?: string
          updated_at?: string
          verification_doc_paths?: string[] | null
          verification_email?: string | null
          verification_phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "claims_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_items: {
        Row: {
          blurb: string | null
          collection_id: string
          created_at: string
          display_order: number
          headline: string | null
          id: string
          listing_id: string
        }
        ComputedFields: never
        Insert: {
          blurb?: string | null
          collection_id: string
          created_at?: string
          display_order?: number
          headline?: string | null
          id?: string
          listing_id: string
        }
        Update: {
          blurb?: string | null
          collection_id?: string
          created_at?: string
          display_order?: number
          headline?: string | null
          id?: string
          listing_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_items_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_items_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_sections: {
        Row: {
          body: string | null
          collection_id: string
          created_at: string
          display_order: number
          heading: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          collection_id: string
          created_at?: string
          display_order?: number
          heading: string
          id?: string
          updated_at?: string
        }
        Update: {
          body?: string | null
          collection_id?: string
          created_at?: string
          display_order?: number
          heading?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_sections_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      collections: {
        Row: {
          body: string | null
          cover_image_path: string | null
          created_at: string
          created_by: string | null
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          slug: string
          subtitle: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          cover_image_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          slug: string
          subtitle?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          body?: string | null
          cover_image_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          slug?: string
          subtitle?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      conversations: {
        Row: {
          created_at: string
          customer_last_read_at: string | null
          customer_listing_id: string | null
          customer_user_id: string
          id: string
          last_message_at: string
          last_message_preview: string | null
          listing_id: string
          owner_last_read_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_last_read_at?: string | null
          customer_listing_id?: string | null
          customer_user_id: string
          id?: string
          last_message_at?: string
          last_message_preview?: string | null
          listing_id: string
          owner_last_read_at?: string | null
        }
        Update: {
          created_at?: string
          customer_last_read_at?: string | null
          customer_listing_id?: string | null
          customer_user_id?: string
          id?: string
          last_message_at?: string
          last_message_preview?: string | null
          listing_id?: string
          owner_last_read_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_customer_listing_id_fkey"
            columns: ["customer_listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      directory_brand_claims: {
        Row: {
          attest_version: string
          attested_at: string
          brand_id: string
          claimant_id: string
          contact_email: string
          created_at: string
          decline_reason: string | null
          id: string
          reviewed_at: string | null
          reviewed_by: string | null
          role_at_brand: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attest_version: string
          attested_at?: string
          brand_id: string
          claimant_id: string
          contact_email: string
          created_at?: string
          decline_reason?: string | null
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          role_at_brand: string
          status?: string
          updated_at?: string
        }
        Update: {
          attest_version?: string
          attested_at?: string
          brand_id?: string
          claimant_id?: string
          contact_email?: string
          created_at?: string
          decline_reason?: string | null
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          role_at_brand?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "directory_brand_claims_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "directory_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "directory_brand_claims_claimant_id_fkey"
            columns: ["claimant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "directory_brand_claims_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      directory_brands: {
        Row: {
          attest_version: string | null
          attested_at: string | null
          brand_updated_at: string | null
          city: string | null
          claimed_by: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          logo_path: string | null
          name: string
          slug: string
          source_note: string
          source_url: string
          state: string | null
          status: string
          updated_at: string
          updated_by: string | null
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          attest_version?: string | null
          attested_at?: string | null
          brand_updated_at?: string | null
          city?: string | null
          claimed_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          logo_path?: string | null
          name: string
          slug: string
          source_note: string
          source_url: string
          state?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          website_url?: string | null
        }
        Update: {
          attest_version?: string | null
          attested_at?: string | null
          brand_updated_at?: string | null
          city?: string | null
          claimed_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          logo_path?: string | null
          name?: string
          slug?: string
          source_note?: string
          source_url?: string
          state?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "directory_brands_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "directory_brands_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "directory_brands_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      directory_products: {
        Row: {
          brand_id: string
          created_at: string
          created_by: string | null
          department: string
          description: string | null
          global_slug: string
          id: string
          image_path: string | null
          name: string
          price_high_cents: number
          price_low_cents: number
          product_type: string | null
          size_text: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          created_at?: string
          created_by?: string | null
          department: string
          description?: string | null
          global_slug: string
          id?: string
          image_path?: string | null
          name: string
          price_high_cents: number
          price_low_cents: number
          product_type?: string | null
          size_text?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          brand_id?: string
          created_at?: string
          created_by?: string | null
          department?: string
          description?: string | null
          global_slug?: string
          id?: string
          image_path?: string | null
          name?: string
          price_high_cents?: number
          price_low_cents?: number
          product_type?: string | null
          size_text?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "directory_products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "directory_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "directory_products_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "directory_products_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      download_grants: {
        Row: {
          created_at: string
          download_count: number
          files: NonNullable<Json>
          first_download_at: string | null
          id: string
          last_download_at: string | null
          max_downloads: number
          order_id: string
          order_item_id: string
          seller_order_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          download_count?: number
          files?: NonNullable<Json>
          first_download_at?: string | null
          id?: string
          last_download_at?: string | null
          max_downloads?: number
          order_id: string
          order_item_id: string
          seller_order_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          download_count?: number
          files?: NonNullable<Json>
          first_download_at?: string | null
          id?: string
          last_download_at?: string | null
          max_downloads?: number
          order_id?: string
          order_item_id?: string
          seller_order_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "download_grants_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "download_grants_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: true
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "download_grants_seller_order_id_fkey"
            columns: ["seller_order_id"]
            isOneToOne: false
            referencedRelation: "seller_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      editorial_articles: {
        Row: {
          author_name: string
          body: string | null
          cover_image_path: string | null
          created_at: string
          created_by: string | null
          id: string
          meta_description: string | null
          published_at: string | null
          slug: string
          status: string
          subtitle: string | null
          tags: string[] | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string
          body?: string | null
          cover_image_path?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          meta_description?: string | null
          published_at?: string | null
          slug: string
          status?: string
          subtitle?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string
        }
        Update: {
          author_name?: string
          body?: string | null
          cover_image_path?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          meta_description?: string | null
          published_at?: string | null
          slug?: string
          status?: string
          subtitle?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      entity_analytics_daily: {
        Row: {
          created_at: string
          cta_clicks: number
          id: string
          listing_id: string
          page_views: number
          saves: number
          search_impressions: number
          shares: number
          snapshot_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cta_clicks?: number
          id?: string
          listing_id: string
          page_views?: number
          saves?: number
          search_impressions?: number
          shares?: number
          snapshot_date: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          cta_clicks?: number
          id?: string
          listing_id?: string
          page_views?: number
          saves?: number
          search_impressions?: number
          shares?: number
          snapshot_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_analytics_daily_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      failed_webhooks: {
        Row: {
          created_at: string
          error_message: string
          event_type: string
          id: string
          payload_json: Json | null
          resolved_at: string | null
          stripe_event_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message: string
          event_type: string
          id?: string
          payload_json?: Json | null
          resolved_at?: string | null
          stripe_event_id?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string
          event_type?: string
          id?: string
          payload_json?: Json | null
          resolved_at?: string | null
          stripe_event_id?: string | null
        }
        Relationships: []
      }
      featured_awards: {
        Row: {
          bucket: string
          created_at: string
          id: string
          listing_id: string
          score: number
          week_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          id?: string
          listing_id: string
          score: number
          week_start: string
        }
        Update: {
          bucket?: string
          created_at?: string
          id?: string
          listing_id?: string
          score?: number
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "featured_awards_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      featured_runs: {
        Row: {
          ran_at: string
          week_start: string
          winners: number
        }
        ComputedFields: never
        Insert: {
          ran_at?: string
          week_start: string
          winners: number
        }
        Update: {
          ran_at?: string
          week_start?: string
          winners?: number
        }
        Relationships: []
      }
      featured_weights: {
        Row: {
          anon_event_points_cap: number
          good_review_min_rating: number
          id: number
          min_winning_score: number
          points_contact_tap: number
          points_good_review: number
          points_save: number
          points_share: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anon_event_points_cap?: number
          good_review_min_rating?: number
          id?: number
          min_winning_score?: number
          points_contact_tap?: number
          points_good_review?: number
          points_save?: number
          points_share?: number
          updated_at?: string
        }
        Update: {
          anon_event_points_cap?: number
          good_review_min_rating?: number
          id?: number
          min_winning_score?: number
          points_contact_tap?: number
          points_good_review?: number
          points_save?: number
          points_share?: number
          updated_at?: string
        }
        Relationships: []
      }
      flow_edges: {
        Row: {
          id: string
          source_node_id: string
          target_node_id: string
          total_amount_cents: number
          transaction_count: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          source_node_id: string
          target_node_id: string
          total_amount_cents?: number
          transaction_count?: number
        }
        Update: {
          id?: string
          source_node_id?: string
          target_node_id?: string
          total_amount_cents?: number
          transaction_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "flow_edges_source_node_id_fkey"
            columns: ["source_node_id"]
            isOneToOne: false
            referencedRelation: "flow_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flow_edges_target_node_id_fkey"
            columns: ["target_node_id"]
            isOneToOne: false
            referencedRelation: "flow_nodes"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_nodes: {
        Row: {
          entity_id: string
          id: string
          last_transaction_at: string | null
          node_type: string
          total_amount_cents: number
          transaction_count: number
        }
        ComputedFields: never
        Insert: {
          entity_id: string
          id?: string
          last_transaction_at?: string | null
          node_type: string
          total_amount_cents?: number
          transaction_count?: number
        }
        Update: {
          entity_id?: string
          id?: string
          last_transaction_at?: string | null
          node_type?: string
          total_amount_cents?: number
          transaction_count?: number
        }
        Relationships: []
      }
      guide_sections: {
        Row: {
          body: string | null
          created_at: string
          display_order: number
          guide_id: string
          heading: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          display_order?: number
          guide_id: string
          heading: string
          id?: string
          updated_at?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          display_order?: number
          guide_id?: string
          heading?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guide_sections_guide_id_fkey"
            columns: ["guide_id"]
            isOneToOne: false
            referencedRelation: "guides"
            referencedColumns: ["id"]
          },
        ]
      }
      guides: {
        Row: {
          city: string | null
          cover_image_path: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          meta_description: string | null
          published_at: string | null
          slug: string
          status: string
          subtitle: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          cover_image_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          meta_description?: string | null
          published_at?: string | null
          slug: string
          status?: string
          subtitle?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          city?: string | null
          cover_image_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          meta_description?: string | null
          published_at?: string | null
          slug?: string
          status?: string
          subtitle?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      job_posting_purchases: {
        Row: {
          amount_cents: number
          created_at: string
          currency: string
          entitlement_key: string | null
          expires_at: string | null
          id: string
          listing_id: string
          paid_at: string | null
          purchased_by: string | null
          source: string
          status: string
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          currency?: string
          entitlement_key?: string | null
          expires_at?: string | null
          id?: string
          listing_id: string
          paid_at?: string | null
          purchased_by?: string | null
          source?: string
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          currency?: string
          entitlement_key?: string | null
          expires_at?: string | null
          id?: string
          listing_id?: string
          paid_at?: string | null
          purchased_by?: string | null
          source?: string
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_posting_purchases_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      launch_subscribe_attempts: {
        Row: {
          attempted_at: string
          id: string
          ip_hash: string
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          id?: string
          ip_hash: string
        }
        Update: {
          attempted_at?: string
          id?: string
          ip_hash?: string
        }
        Relationships: []
      }
      launch_subscribers: {
        Row: {
          created_at: string
          email: string
          id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          source?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          source?: string
        }
        Relationships: []
      }
      listing_attributes: {
        Row: {
          created_at: string
          listing_id: string
          value_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          listing_id: string
          value_id: string
        }
        Update: {
          created_at?: string
          listing_id?: string
          value_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_attributes_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_attributes_value_id_fkey"
            columns: ["value_id"]
            isOneToOne: false
            referencedRelation: "attribute_values"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_booking_settings: {
        Row: {
          ask_date: boolean
          ask_party_size: boolean
          enabled: boolean
          listing_id: string
          prompt: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ask_date?: boolean
          ask_party_size?: boolean
          enabled?: boolean
          listing_id: string
          prompt?: string | null
          updated_at?: string
        }
        Update: {
          ask_date?: boolean
          ask_party_size?: boolean
          enabled?: boolean
          listing_id?: string
          prompt?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_booking_settings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_buttons: {
        Row: {
          created_at: string
          id: string
          label_override: string | null
          listing_id: string
          position: number
          type: string
          value: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label_override?: string | null
          listing_id: string
          position?: number
          type: string
          value?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          label_override?: string | null
          listing_id?: string
          position?: number
          type?: string
          value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_buttons_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_credentials: {
        Row: {
          created_at: string
          id: string
          issuer: string | null
          kind: string
          listing_id: string
          sort_order: number
          title: string
          updated_at: string
          url: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          issuer?: string | null
          kind: string
          listing_id: string
          sort_order?: number
          title: string
          updated_at?: string
          url?: string | null
          year?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          issuer?: string | null
          kind?: string
          listing_id?: string
          sort_order?: number
          title?: string
          updated_at?: string
          url?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_credentials_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_deals: {
        Row: {
          code: string | null
          created_at: string
          description: string | null
          ends_at: string | null
          id: string
          listing_id: string
          starts_at: string
          status: string
          terms: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          listing_id: string
          starts_at?: string
          status?: string
          terms?: string | null
          title: string
        }
        Update: {
          code?: string | null
          created_at?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          listing_id?: string
          starts_at?: string
          status?: string
          terms?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_deals_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_details_business: {
        Row: {
          accepts_reservations: boolean | null
          address_line_1: string | null
          address_line_2: string | null
          city_text: string | null
          created_at: string
          cta_label_override: string | null
          cta_type: string
          cta_url: string | null
          description: string | null
          email: string | null
          founded_year: number | null
          hours: Json | null
          hours_notes: string | null
          lat: number | null
          listing_id: string
          lng: number | null
          phone: string | null
          price_range: string | null
          ships_nationwide: boolean
          social_facebook: string | null
          social_instagram: string | null
          social_linkedin: string | null
          social_tiktok: string | null
          social_twitter: string | null
          social_youtube: string | null
          state: string | null
          updated_at: string
          video_embed_url: string | null
          video_path: string | null
          website_url: string | null
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          accepts_reservations?: boolean | null
          address_line_1?: string | null
          address_line_2?: string | null
          city_text?: string | null
          created_at?: string
          cta_label_override?: string | null
          cta_type?: string
          cta_url?: string | null
          description?: string | null
          email?: string | null
          founded_year?: number | null
          hours?: Json | null
          hours_notes?: string | null
          lat?: number | null
          listing_id: string
          lng?: number | null
          phone?: string | null
          price_range?: string | null
          ships_nationwide?: boolean
          social_facebook?: string | null
          social_instagram?: string | null
          social_linkedin?: string | null
          social_tiktok?: string | null
          social_twitter?: string | null
          social_youtube?: string | null
          state?: string | null
          updated_at?: string
          video_embed_url?: string | null
          video_path?: string | null
          website_url?: string | null
          zip?: string | null
        }
        Update: {
          accepts_reservations?: boolean | null
          address_line_1?: string | null
          address_line_2?: string | null
          city_text?: string | null
          created_at?: string
          cta_label_override?: string | null
          cta_type?: string
          cta_url?: string | null
          description?: string | null
          email?: string | null
          founded_year?: number | null
          hours?: Json | null
          hours_notes?: string | null
          lat?: number | null
          listing_id?: string
          lng?: number | null
          phone?: string | null
          price_range?: string | null
          ships_nationwide?: boolean
          social_facebook?: string | null
          social_instagram?: string | null
          social_linkedin?: string | null
          social_tiktok?: string | null
          social_twitter?: string | null
          social_youtube?: string | null
          state?: string | null
          updated_at?: string
          video_embed_url?: string | null
          video_path?: string | null
          website_url?: string | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_details_business_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_details_event: {
        Row: {
          city_text: string | null
          created_at: string
          cta_type: string
          cta_url: string | null
          description: string | null
          ends_at: string | null
          is_online: boolean
          lat: number | null
          lng: number | null
          listing_id: string
          organizer_listing_id: string | null
          price_text: string | null
          starts_at: string
          state: string | null
          ticket_notes: string | null
          ticket_url: string | null
          tickets_sold_out: boolean
          timezone: string | null
          updated_at: string
          venue_address: string | null
          venue_name: string | null
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          city_text?: string | null
          created_at?: string
          cta_type?: string
          cta_url?: string | null
          description?: string | null
          ends_at?: string | null
          is_online?: boolean
          lat?: number | null
          lng?: number | null
          listing_id: string
          organizer_listing_id?: string | null
          price_text?: string | null
          starts_at: string
          state?: string | null
          ticket_notes?: string | null
          ticket_url?: string | null
          tickets_sold_out?: boolean
          timezone?: string | null
          updated_at?: string
          venue_address?: string | null
          venue_name?: string | null
          zip?: string | null
        }
        Update: {
          city_text?: string | null
          created_at?: string
          cta_type?: string
          cta_url?: string | null
          description?: string | null
          ends_at?: string | null
          is_online?: boolean
          lat?: number | null
          lng?: number | null
          listing_id?: string
          organizer_listing_id?: string | null
          price_text?: string | null
          starts_at?: string
          state?: string | null
          ticket_notes?: string | null
          ticket_url?: string | null
          tickets_sold_out?: boolean
          timezone?: string | null
          updated_at?: string
          venue_address?: string | null
          venue_name?: string | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_details_event_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_details_event_organizer_listing_id_fkey"
            columns: ["organizer_listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_details_job: {
        Row: {
          apply_email: string | null
          apply_url: string | null
          closes_at: string | null
          created_at: string
          cta_type: string
          cta_url: string | null
          description: string | null
          employment_type: string
          hiring_listing_id: string | null
          listing_id: string
          posted_at: string
          salary_currency: string
          salary_max: number | null
          salary_min: number | null
          salary_period: string | null
          updated_at: string
          workplace_type: string
        }
        ComputedFields: never
        Insert: {
          apply_email?: string | null
          apply_url?: string | null
          closes_at?: string | null
          created_at?: string
          cta_type?: string
          cta_url?: string | null
          description?: string | null
          employment_type: string
          hiring_listing_id?: string | null
          listing_id: string
          posted_at?: string
          salary_currency?: string
          salary_max?: number | null
          salary_min?: number | null
          salary_period?: string | null
          updated_at?: string
          workplace_type?: string
        }
        Update: {
          apply_email?: string | null
          apply_url?: string | null
          closes_at?: string | null
          created_at?: string
          cta_type?: string
          cta_url?: string | null
          description?: string | null
          employment_type?: string
          hiring_listing_id?: string | null
          listing_id?: string
          posted_at?: string
          salary_currency?: string
          salary_max?: number | null
          salary_min?: number | null
          salary_period?: string | null
          updated_at?: string
          workplace_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_details_job_hiring_listing_id_fkey"
            columns: ["hiring_listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_details_job_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_documents: {
        Row: {
          created_at: string
          id: string
          label: string
          listing_id: string
          path: string
          size_bytes: number
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          listing_id: string
          path: string
          size_bytes: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          listing_id?: string
          path?: string
          size_bytes?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_documents_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_embeddings: {
        Row: {
          content_hash: string
          embedded_at: string
          embedding: string
          listing_id: string
          model: string
        }
        ComputedFields: never
        Insert: {
          content_hash: string
          embedded_at?: string
          embedding: string
          listing_id: string
          model: string
        }
        Update: {
          content_hash?: string
          embedded_at?: string
          embedding?: string
          listing_id?: string
          model?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_embeddings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_faqs: {
        Row: {
          answer: string
          created_at: string
          display_order: number
          id: string
          is_visible: boolean
          listing_id: string
          question: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string
          display_order?: number
          id?: string
          is_visible?: boolean
          listing_id: string
          question: string
          updated_at?: string
        }
        Update: {
          answer?: string
          created_at?: string
          display_order?: number
          id?: string
          is_visible?: boolean
          listing_id?: string
          question?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_faqs_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_highlights: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          kind: string
          listing_id: string
          sort_order: number
          text: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          kind: string
          listing_id: string
          sort_order?: number
          text?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          kind?: string
          listing_id?: string
          sort_order?: number
          text?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_highlights_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_hours: {
        Row: {
          closes_at: string
          created_at: string
          day_of_week: number
          id: string
          is_closed: boolean
          listing_id: string
          opens_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closes_at: string
          created_at?: string
          day_of_week: number
          id?: string
          is_closed?: boolean
          listing_id: string
          opens_at: string
          updated_at?: string
        }
        Update: {
          closes_at?: string
          created_at?: string
          day_of_week?: number
          id?: string
          is_closed?: boolean
          listing_id?: string
          opens_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_hours_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_hours_overrides: {
        Row: {
          close: string | null
          closed: boolean
          created_at: string
          date: string
          label: string | null
          listing_id: string
          open: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          close?: string | null
          closed?: boolean
          created_at?: string
          date: string
          label?: string | null
          listing_id: string
          open?: string | null
          updated_at?: string
        }
        Update: {
          close?: string | null
          closed?: boolean
          created_at?: string
          date?: string
          label?: string | null
          listing_id?: string
          open?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_hours_overrides_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_links: {
        Row: {
          created_at: string
          display_order: number
          id: string
          label: string | null
          link_type: string
          listing_id: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          label?: string | null
          link_type: string
          listing_id: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          label?: string | null
          link_type?: string
          listing_id?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_links_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_location_links: {
        Row: {
          created_at: string
          location_listing_id: string
          owner_user_id: string
          primary_listing_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          location_listing_id: string
          owner_user_id: string
          primary_listing_id: string
        }
        Update: {
          created_at?: string
          location_listing_id?: string
          owner_user_id?: string
          primary_listing_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_location_links_location_listing_id_fkey"
            columns: ["location_listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_location_links_primary_listing_id_fkey"
            columns: ["primary_listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_order_platforms: {
        Row: {
          created_at: string
          listing_id: string
          platform: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          listing_id: string
          platform: string
          url: string
        }
        Update: {
          created_at?: string
          listing_id?: string
          platform?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_order_platforms_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_posts: {
        Row: {
          body: string | null
          button_label: string | null
          button_url: string | null
          created_at: string
          ends_at: string
          headline: string
          id: string
          image_path: string | null
          listing_id: string
          starts_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          button_label?: string | null
          button_url?: string | null
          created_at?: string
          ends_at: string
          headline: string
          id?: string
          image_path?: string | null
          listing_id: string
          starts_at?: string
          status?: string
        }
        Update: {
          body?: string | null
          button_label?: string | null
          button_url?: string | null
          created_at?: string
          ends_at?: string
          headline?: string
          id?: string
          image_path?: string | null
          listing_id?: string
          starts_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_posts_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_stockist_areas: {
        Row: {
          kind: string
          stockist_id: string
          value: string
        }
        ComputedFields: never
        Insert: {
          kind: string
          stockist_id: string
          value: string
        }
        Update: {
          kind?: string
          stockist_id?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_stockist_areas_stockist_id_fkey"
            columns: ["stockist_id"]
            isOneToOne: false
            referencedRelation: "listing_stockists"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_stockists: {
        Row: {
          chain_slug: string | null
          created_at: string
          id: string
          listing_id: string
          nationwide: boolean
          position: number
          store_name: string | null
        }
        ComputedFields: never
        Insert: {
          chain_slug?: string | null
          created_at?: string
          id?: string
          listing_id: string
          nationwide?: boolean
          position?: number
          store_name?: string | null
        }
        Update: {
          chain_slug?: string | null
          created_at?: string
          id?: string
          listing_id?: string
          nationwide?: boolean
          position?: number
          store_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_stockists_chain_slug_fkey"
            columns: ["chain_slug"]
            isOneToOne: false
            referencedRelation: "retail_chains"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "listing_stockists_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_tags: {
        Row: {
          created_at: string
          listing_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          listing_id: string
          tag_id: string
        }
        Update: {
          created_at?: string
          listing_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_tags_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_team_members: {
        Row: {
          bio: string | null
          created_at: string
          id: string
          is_founder: boolean
          listing_id: string
          name: string
          photo_path: string | null
          role: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          id?: string
          is_founder?: boolean
          listing_id: string
          name: string
          photo_path?: string | null
          role?: string | null
          sort_order?: number
        }
        Update: {
          bio?: string | null
          created_at?: string
          id?: string
          is_founder?: boolean
          listing_id?: string
          name?: string
          photo_path?: string | null
          role?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "listing_team_members_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_videos: {
        Row: {
          created_at: string
          embed_url: string | null
          file_path: string | null
          id: string
          kind: string
          listing_id: string
          position: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          embed_url?: string | null
          file_path?: string | null
          id?: string
          kind: string
          listing_id: string
          position?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          embed_url?: string | null
          file_path?: string | null
          id?: string
          kind?: string
          listing_id?: string
          position?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_videos_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listings: {
        Row: {
          activity_score: number
          admin_notes: string | null
          auto_archive_at: string | null
          auto_expire_at: string | null
          avg_rating: number | null
          canonical_url: string | null
          category_id: string
          certification_auto_granted_at: string | null
          city_id: string | null
          claim_id: string | null
          collective_name_opt_in: boolean
          cover_image_path: string | null
          created_at: string
          deleted_at: string | null
          discover_hold: boolean
          entity_type: string
          extra_levels: string[]
          flag_status: string
          id: string
          is_featured: boolean
          is_sponsored: boolean
          is_vendor: boolean
          json_ld_type: string | null
          last_admin_updated_at: string | null
          last_edited_by_owner_at: string | null
          location_type: string
          logo_path: string | null
          messaging_enabled: boolean
          meta_description: string | null
          meta_title: string | null
          moderation_notes: string | null
          name: string
          noindex: boolean
          og_image_path: string | null
          open_to_partnerships: boolean
          owner_user_id: string | null
          ownership_attested: boolean
          ownership_attested_at: string | null
          ownership_label: string
          page_look: string | null
          peak_tier: string | null
          primary_level: string
          published_at: string | null
          review_count: number
          save_count: number
          search_vector: unknown
          service_area_description: string | null
          ships_nationwide: boolean
          sitemap_include: boolean
          slug: string
          source: string
          sponsored_expires_at: string | null
          sponsored_placement_type: string | null
          stale_flagged_at: string | null
          status: string
          subcategory_ids: string[] | null
          submitted_by: string | null
          tagline: string | null
          tier: string
          trust_tier: string
          updated_at: string
          updated_by: string | null
          verification_docs: string[] | null
          verification_notes: string | null
          verification_status: string
          verified_at: string | null
          verified_by: string | null
          view_count: number
        }
        ComputedFields: never
        Insert: {
          activity_score?: number
          admin_notes?: string | null
          auto_archive_at?: string | null
          auto_expire_at?: string | null
          avg_rating?: number | null
          canonical_url?: string | null
          category_id: string
          certification_auto_granted_at?: string | null
          city_id?: string | null
          claim_id?: string | null
          collective_name_opt_in?: boolean
          cover_image_path?: string | null
          created_at?: string
          deleted_at?: string | null
          discover_hold?: boolean
          entity_type: string
          extra_levels?: string[]
          flag_status?: string
          id?: string
          is_featured?: boolean
          is_sponsored?: boolean
          is_vendor?: boolean
          json_ld_type?: string | null
          last_admin_updated_at?: string | null
          last_edited_by_owner_at?: string | null
          location_type?: string
          logo_path?: string | null
          messaging_enabled?: boolean
          meta_description?: string | null
          meta_title?: string | null
          moderation_notes?: string | null
          name: string
          noindex?: boolean
          og_image_path?: string | null
          open_to_partnerships?: boolean
          owner_user_id?: string | null
          ownership_attested?: boolean
          ownership_attested_at?: string | null
          ownership_label?: string
          page_look?: string | null
          peak_tier?: string | null
          primary_level: string
          published_at?: string | null
          review_count?: number
          save_count?: number
          search_vector?: unknown
          service_area_description?: string | null
          ships_nationwide?: boolean
          sitemap_include?: boolean
          slug: string
          source?: string
          sponsored_expires_at?: string | null
          sponsored_placement_type?: string | null
          stale_flagged_at?: string | null
          status?: string
          subcategory_ids?: string[] | null
          submitted_by?: string | null
          tagline?: string | null
          tier?: string
          trust_tier?: string
          updated_at?: string
          updated_by?: string | null
          verification_docs?: string[] | null
          verification_notes?: string | null
          verification_status?: string
          verified_at?: string | null
          verified_by?: string | null
          view_count?: number
        }
        Update: {
          activity_score?: number
          admin_notes?: string | null
          auto_archive_at?: string | null
          auto_expire_at?: string | null
          avg_rating?: number | null
          canonical_url?: string | null
          category_id?: string
          certification_auto_granted_at?: string | null
          city_id?: string | null
          claim_id?: string | null
          collective_name_opt_in?: boolean
          cover_image_path?: string | null
          created_at?: string
          deleted_at?: string | null
          discover_hold?: boolean
          entity_type?: string
          extra_levels?: string[]
          flag_status?: string
          id?: string
          is_featured?: boolean
          is_sponsored?: boolean
          is_vendor?: boolean
          json_ld_type?: string | null
          last_admin_updated_at?: string | null
          last_edited_by_owner_at?: string | null
          location_type?: string
          logo_path?: string | null
          messaging_enabled?: boolean
          meta_description?: string | null
          meta_title?: string | null
          moderation_notes?: string | null
          name?: string
          noindex?: boolean
          og_image_path?: string | null
          open_to_partnerships?: boolean
          owner_user_id?: string | null
          ownership_attested?: boolean
          ownership_attested_at?: string | null
          ownership_label?: string
          page_look?: string | null
          peak_tier?: string | null
          primary_level?: string
          published_at?: string | null
          review_count?: number
          save_count?: number
          search_vector?: unknown
          service_area_description?: string | null
          ships_nationwide?: boolean
          sitemap_include?: boolean
          slug?: string
          source?: string
          sponsored_expires_at?: string | null
          sponsored_placement_type?: string | null
          stale_flagged_at?: string | null
          status?: string
          subcategory_ids?: string[] | null
          submitted_by?: string | null
          tagline?: string | null
          tier?: string
          trust_tier?: string
          updated_at?: string
          updated_by?: string | null
          verification_docs?: string[] | null
          verification_notes?: string | null
          verification_status?: string
          verified_at?: string | null
          verified_by?: string | null
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "listings_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listings_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listings_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_products: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          category_id: string | null
          compare_at_price_cents: number | null
          cover_image_url: string | null
          created_at: string
          created_by: string | null
          department: string | null
          description: string | null
          external_handle: string | null
          external_id: string | null
          external_purchase_url: string | null
          global_slug: string
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          imported_at: string | null
          listing_id: string
          made_with_ai: boolean
          name: string
          price_cents: number | null
          price_display_text: string | null
          product_kind: string
          product_type: string | null
          restricted_attested_at: string | null
          restricted_category: string | null
          return_policy_days: number | null
          return_policy_note: string | null
          review_status: string
          shipping_options: string
          shipping_profile_id: string | null
          ships_to_override: string[] | null
          slug: string
          source: string
          source_url: string | null
          status: string
          tags: string[] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          category_id?: string | null
          compare_at_price_cents?: number | null
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          description?: string | null
          external_handle?: string | null
          external_id?: string | null
          external_purchase_url?: string | null
          global_slug: string
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          imported_at?: string | null
          listing_id: string
          made_with_ai?: boolean
          name: string
          price_cents?: number | null
          price_display_text?: string | null
          product_kind?: string
          product_type?: string | null
          restricted_attested_at?: string | null
          restricted_category?: string | null
          return_policy_days?: number | null
          return_policy_note?: string | null
          review_status?: string
          shipping_options?: string
          shipping_profile_id?: string | null
          ships_to_override?: string[] | null
          slug: string
          source?: string
          source_url?: string | null
          status?: string
          tags?: string[] | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          category_id?: string | null
          compare_at_price_cents?: number | null
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          description?: string | null
          external_handle?: string | null
          external_id?: string | null
          external_purchase_url?: string | null
          global_slug?: string
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          imported_at?: string | null
          listing_id?: string
          made_with_ai?: boolean
          name?: string
          price_cents?: number | null
          price_display_text?: string | null
          product_kind?: string
          product_type?: string | null
          restricted_attested_at?: string | null
          restricted_category?: string | null
          return_policy_days?: number | null
          return_policy_note?: string | null
          review_status?: string
          shipping_options?: string
          shipping_profile_id?: string | null
          ships_to_override?: string[] | null
          slug?: string
          source?: string
          source_url?: string | null
          status?: string
          tags?: string[] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_products_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_products_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_products_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mp_shipping_profile_fk"
            columns: ["shipping_profile_id", "listing_id"]
            isOneToOne: false
            referencedRelation: "shipping_profiles"
            referencedColumns: ["id", "listing_id"]
          },
        ]
      }
      marketplace_services: {
        Row: {
          booking_url: string | null
          cover_image_url: string | null
          created_at: string
          created_by: string | null
          delivery_mode: string
          description: string | null
          duration_text: string | null
          global_slug: string
          id: string
          listing_id: string
          name: string
          package_options: Json | null
          price_display_text: string | null
          slug: string
          starting_price_cents: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_url?: string | null
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          delivery_mode?: string
          description?: string | null
          duration_text?: string | null
          global_slug: string
          id?: string
          listing_id: string
          name: string
          package_options?: Json | null
          price_display_text?: string | null
          slug: string
          starting_price_cents?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          booking_url?: string | null
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          delivery_mode?: string
          description?: string | null
          duration_text?: string | null
          global_slug?: string
          id?: string
          listing_id?: string
          name?: string
          package_options?: Json | null
          price_display_text?: string | null
          slug?: string
          starting_price_cents?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_services_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_services_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      media_attachments: {
        Row: {
          ai_made: boolean
          album: string | null
          alt_text: string | null
          created_at: string
          display_order: number
          entity_id: string
          entity_type: string
          file_path: string
          file_size_bytes: number
          file_type: string
          height: number | null
          id: string
          is_approved: boolean
          is_portfolio_primary: boolean
          uploaded_by: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          ai_made?: boolean
          album?: string | null
          alt_text?: string | null
          created_at?: string
          display_order?: number
          entity_id: string
          entity_type: string
          file_path: string
          file_size_bytes: number
          file_type: string
          height?: number | null
          id?: string
          is_approved?: boolean
          is_portfolio_primary?: boolean
          uploaded_by?: string | null
          width?: number | null
        }
        Update: {
          ai_made?: boolean
          album?: string | null
          alt_text?: string | null
          created_at?: string
          display_order?: number
          entity_id?: string
          entity_type?: string
          file_path?: string
          file_size_bytes?: number
          file_type?: string
          height?: number | null
          id?: string
          is_approved?: boolean
          is_portfolio_primary?: boolean
          uploaded_by?: string | null
          width?: number | null
        }
        Relationships: []
      }
      message_blocks: {
        Row: {
          blocked_user_id: string
          created_at: string
          owner_user_id: string
        }
        ComputedFields: never
        Insert: {
          blocked_user_id: string
          created_at?: string
          owner_user_id: string
        }
        Update: {
          blocked_user_id?: string
          created_at?: string
          owner_user_id?: string
        }
        Relationships: []
      }
      message_saved_replies: {
        Row: {
          body: string
          created_at: string
          id: string
          kind: string
          owner_user_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          kind?: string
          owner_user_id: string
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          kind?: string
          owner_user_id?: string
          title?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          hidden_at: string | null
          id: string
          sender_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          hidden_at?: string | null
          id?: string
          sender_user_id?: string | null
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          hidden_at?: string | null
          id?: string
          sender_user_id?: string | null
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
      messaging_suspensions: {
        Row: {
          queue_item_id: string | null
          suspended_at: string
          suspended_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          queue_item_id?: string | null
          suspended_at?: string
          suspended_by?: string | null
          user_id: string
        }
        Update: {
          queue_item_id?: string | null
          suspended_at?: string
          suspended_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messaging_suspensions_queue_item_id_fkey"
            columns: ["queue_item_id"]
            isOneToOne: false
            referencedRelation: "moderation_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_queue: {
        Row: {
          assigned_to: string | null
          created_at: string
          details: Json | null
          entity_id: string
          entity_type: string
          id: string
          priority: number
          queue_type: string
          resolved_at: string | null
          status: string
          submitted_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          details?: Json | null
          entity_id: string
          entity_type: string
          id?: string
          priority?: number
          queue_type: string
          resolved_at?: string | null
          status?: string
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string
          entity_type?: string
          id?: string
          priority?: number
          queue_type?: string
          resolved_at?: string | null
          status?: string
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      notification_prefs: {
        Row: {
          back_in_stock: boolean
          business_replied: boolean
          created_at: string
          list_alerts: boolean
          owner_weekly: boolean
          reorder: boolean
          day_plan: boolean
          timezone: string | null
          updated_at: string
          user_id: string
          weekly_edit: boolean
        }
        ComputedFields: never
        Insert: {
          back_in_stock?: boolean
          business_replied?: boolean
          created_at?: string
          list_alerts?: boolean
          owner_weekly?: boolean
          reorder?: boolean
          day_plan?: boolean
          timezone?: string | null
          updated_at?: string
          user_id: string
          weekly_edit?: boolean
        }
        Update: {
          back_in_stock?: boolean
          business_replied?: boolean
          created_at?: string
          list_alerts?: boolean
          owner_weekly?: boolean
          reorder?: boolean
          day_plan?: boolean
          timezone?: string | null
          updated_at?: string
          user_id?: string
          weekly_edit?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "notification_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_sends: {
        Row: {
          id: number
          kind: string
          ref: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: never
          kind: string
          ref: string
          sent_at?: string
          user_id: string
        }
        Update: {
          id?: never
          kind?: string
          ref?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_sends_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_cases: {
        Row: {
          buyer_note: string
          buyer_photos: string[]
          created_at: string
          decided_by: string | null
          decision_note: string | null
          escalated_at: string | null
          id: string
          kind: string
          order_id: string
          refund_id: string | null
          resolved_at: string | null
          respond_by: string
          responded_at: string | null
          seller_note: string | null
          seller_order_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_note: string
          buyer_photos?: string[]
          created_at?: string
          decided_by?: string | null
          decision_note?: string | null
          escalated_at?: string | null
          id?: string
          kind: string
          order_id: string
          refund_id?: string | null
          resolved_at?: string | null
          respond_by: string
          responded_at?: string | null
          seller_note?: string | null
          seller_order_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          buyer_note?: string
          buyer_photos?: string[]
          created_at?: string
          decided_by?: string | null
          decision_note?: string | null
          escalated_at?: string | null
          id?: string
          kind?: string
          order_id?: string
          refund_id?: string | null
          resolved_at?: string | null
          respond_by?: string
          responded_at?: string | null
          seller_note?: string | null
          seller_order_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_cases_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_cases_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_cases_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "refunds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_cases_seller_order_id_fkey"
            columns: ["seller_order_id"]
            isOneToOne: false
            referencedRelation: "seller_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_dispute_notes: {
        Row: {
          created_at: string
          dispute_id: string
          id: string
          listing_id: string
          note: string
          photos: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dispute_id: string
          id?: string
          listing_id: string
          note: string
          photos?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          dispute_id?: string
          id?: string
          listing_id?: string
          note?: string
          photos?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_dispute_notes_dispute_id_fkey"
            columns: ["dispute_id"]
            isOneToOne: false
            referencedRelation: "order_disputes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_dispute_notes_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      order_disputes: {
        Row: {
          amount_cents: number
          charge_id: string | null
          closed_at: string | null
          evidence_due_by: string | null
          evidence_submitted_at: string | null
          fee_cents: number
          id: string
          opened_at: string
          order_id: string
          outcome: string | null
          reason: string | null
          recovered_at: string | null
          status: string
          stripe_dispute_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          charge_id?: string | null
          closed_at?: string | null
          evidence_due_by?: string | null
          evidence_submitted_at?: string | null
          fee_cents?: number
          id?: string
          opened_at?: string
          order_id: string
          outcome?: string | null
          reason?: string | null
          recovered_at?: string | null
          status: string
          stripe_dispute_id: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          charge_id?: string | null
          closed_at?: string | null
          evidence_due_by?: string | null
          evidence_submitted_at?: string | null
          fee_cents?: number
          id?: string
          opened_at?: string
          order_id?: string
          outcome?: string | null
          reason?: string | null
          recovered_at?: string | null
          status?: string
          stripe_dispute_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_disputes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          created_at: string
          detail: NonNullable<Json>
          id: number
          kind: string
          order_id: string
          seller_order_id: string | null
          stripe_event_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          kind: string
          order_id: string
          seller_order_id?: string | null
          stripe_event_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          kind?: string
          order_id?: string
          seller_order_id?: string | null
          stripe_event_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_events_seller_order_id_fkey"
            columns: ["seller_order_id"]
            isOneToOne: false
            referencedRelation: "seller_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          image_path: string | null
          order_id: string
          product_id: string | null
          product_kind: string
          quantity: number
          seller_order_id: string
          tax_cents: number
          title: string
          unit_price_cents: number
          variant_id: string | null
          variant_label: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_path?: string | null
          order_id: string
          product_id?: string | null
          product_kind: string
          quantity: number
          seller_order_id: string
          tax_cents?: number
          title: string
          unit_price_cents: number
          variant_id?: string | null
          variant_label?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          image_path?: string | null
          order_id?: string
          product_id?: string | null
          product_kind?: string
          quantity?: number
          seller_order_id?: string
          tax_cents?: number
          title?: string
          unit_price_cents?: number
          variant_id?: string | null
          variant_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_purchasable_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_seller_order_id_fkey"
            columns: ["seller_order_id"]
            isOneToOne: false
            referencedRelation: "seller_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          canceled_at: string | null
          created_at: string
          currency: string
          digital_consent_at: string | null
          email: string
          id: string
          items_cents: number
          needs_review: boolean
          paid_at: string | null
          profile_id: string | null
          public_ref: string
          review_reason: string | null
          shipping_address: Json | null
          shipping_cents: number
          shipping_name: string | null
          status: string
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          tax_cents: number
          terms_version: string
          total_cents: number
          transfer_group: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          canceled_at?: string | null
          created_at?: string
          currency?: string
          digital_consent_at?: string | null
          email: string
          id?: string
          items_cents: number
          needs_review?: boolean
          paid_at?: string | null
          profile_id?: string | null
          public_ref: string
          review_reason?: string | null
          shipping_address?: Json | null
          shipping_cents?: number
          shipping_name?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          tax_cents?: number
          terms_version: string
          total_cents: number
          transfer_group: string
          updated_at?: string
        }
        Update: {
          canceled_at?: string | null
          created_at?: string
          currency?: string
          digital_consent_at?: string | null
          email?: string
          id?: string
          items_cents?: number
          needs_review?: boolean
          paid_at?: string | null
          profile_id?: string | null
          public_ref?: string
          review_reason?: string | null
          shipping_address?: Json | null
          shipping_cents?: number
          shipping_name?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          tax_cents?: number
          terms_version?: string
          total_cents?: number
          transfer_group?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      page_do_not_re_add: {
        Row: {
          city_name: string | null
          city_slug: string | null
          marked_at: string
          name: string
          page_id: string
          reason: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          city_name?: string | null
          city_slug?: string | null
          marked_at?: string
          name: string
          page_id: string
          reason: string
          slug: string
        }
        Update: {
          city_name?: string | null
          city_slug?: string | null
          marked_at?: string
          name?: string
          page_id?: string
          reason?: string
          slug?: string
        }
        Relationships: []
      }
      plan_covered_pages: {
        Row: {
          added_at: string
          listing_id: string
          owner_user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          listing_id: string
          owner_user_id: string
        }
        Update: {
          added_at?: string
          listing_id?: string
          owner_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_covered_pages_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          created_at: string
          display_order: number
          features: NonNullable<Json>
          id: string
          is_active: boolean
          name: string
          plan_key: string | null
          price_monthly: number
          price_yearly: number
          stripe_price_id_monthly: string | null
          stripe_price_id_yearly: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          name: string
          plan_key?: string | null
          price_monthly?: number
          price_yearly?: number
          stripe_price_id_monthly?: string | null
          stripe_price_id_yearly?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          name?: string
          plan_key?: string | null
          price_monthly?: number
          price_yearly?: number
          stripe_price_id_monthly?: string | null
          stripe_price_id_yearly?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      problem_reports: {
        Row: {
          body: string
          created_at: string
          id: string
          page_path: string
          pr_ref: string | null
          role: string | null
          status: string
          updated_at: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          page_path: string
          pr_ref?: string | null
          role?: string | null
          status?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          page_path?: string
          pr_ref?: string | null
          role?: string | null
          status?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      product_files: {
        Row: {
          bytes: number
          created_at: string
          filename: string
          id: string
          mime: string
          product_id: string
          scan_attempts: number
          scan_error: string | null
          scan_findings: string[] | null
          scan_id: string | null
          scan_requested_at: string | null
          scan_status: string
          scanned_at: string | null
          sha256: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          bytes: number
          created_at?: string
          filename: string
          id?: string
          mime: string
          product_id: string
          scan_attempts?: number
          scan_error?: string | null
          scan_findings?: string[] | null
          scan_id?: string | null
          scan_requested_at?: string | null
          scan_status?: string
          scanned_at?: string | null
          sha256: string
          storage_path: string
        }
        Update: {
          bytes?: number
          created_at?: string
          filename?: string
          id?: string
          mime?: string
          product_id?: string
          scan_attempts?: number
          scan_error?: string | null
          scan_findings?: string[] | null
          scan_id?: string | null
          scan_requested_at?: string | null
          scan_status?: string
          scanned_at?: string | null
          sha256?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_files_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_files_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_purchasable_products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          alt: string | null
          attest_version: string | null
          created_at: string
          id: string
          kind: string
          position: number
          product_id: string
          provenance: NonNullable<Json>
          real_confirmed_at: string | null
          real_confirmed_by: string | null
          review_status: string
          source_url: string | null
          storage_path: string
          suggested_slot: string | null
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          alt?: string | null
          attest_version?: string | null
          created_at?: string
          id?: string
          kind?: string
          position?: number
          product_id: string
          provenance?: NonNullable<Json>
          real_confirmed_at?: string | null
          real_confirmed_by?: string | null
          review_status?: string
          source_url?: string | null
          storage_path: string
          suggested_slot?: string | null
          variant_id?: string | null
        }
        Update: {
          alt?: string | null
          attest_version?: string | null
          created_at?: string
          id?: string
          kind?: string
          position?: number
          product_id?: string
          provenance?: NonNullable<Json>
          real_confirmed_at?: string | null
          real_confirmed_by?: string | null
          review_status?: string
          source_url?: string | null
          storage_path?: string
          suggested_slot?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_images_attested_by_fkey"
            columns: ["real_confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_purchasable_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_proof_requests: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          due_at: string
          id: string
          listing_id: string
          note: string | null
          overdue_at: string | null
          product_id: string
          queue_item_id: string | null
          reminded_at: string | null
          requested_at: string
          requested_by: string
          status: string
          storage_path: string | null
          uploaded_at: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          due_at: string
          id?: string
          listing_id: string
          note?: string | null
          overdue_at?: string | null
          product_id: string
          queue_item_id?: string | null
          reminded_at?: string | null
          requested_at?: string
          requested_by: string
          status?: string
          storage_path?: string | null
          uploaded_at?: string | null
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          due_at?: string
          id?: string
          listing_id?: string
          note?: string | null
          overdue_at?: string | null
          product_id?: string
          queue_item_id?: string | null
          reminded_at?: string | null
          requested_at?: string
          requested_by?: string
          status?: string
          storage_path?: string | null
          uploaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_proof_requests_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_proof_requests_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_proof_requests_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_purchasable_products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          created_at: string
          external_id: string | null
          id: string
          is_active: boolean
          looks_different: boolean
          low_stock_threshold: number | null
          option1_name: string | null
          option1_value: string | null
          option2_name: string | null
          option2_value: string | null
          position: number
          price_cents: number | null
          product_id: string
          quantity: number
          sku: string | null
          stock_mode: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_id?: string | null
          id?: string
          is_active?: boolean
          looks_different?: boolean
          low_stock_threshold?: number | null
          option1_name?: string | null
          option1_value?: string | null
          option2_name?: string | null
          option2_value?: string | null
          position?: number
          price_cents?: number | null
          product_id: string
          quantity?: number
          sku?: string | null
          stock_mode?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          external_id?: string | null
          id?: string
          is_active?: boolean
          looks_different?: boolean
          low_stock_threshold?: number | null
          option1_name?: string | null
          option1_value?: string | null
          option2_name?: string | null
          option2_value?: string | null
          position?: number
          price_cents?: number | null
          product_id?: string
          quantity?: number
          sku?: string | null
          stock_mode?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_purchasable_products"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          city_id: string | null
          created_at: string
          display_name: string | null
          home_place_geoid: string | null
          id: string
          receipt_counted_emails: boolean
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          city_id?: string | null
          created_at?: string
          display_name?: string | null
          home_place_geoid?: string | null
          id: string
          receipt_counted_emails?: boolean
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          city_id?: string | null
          created_at?: string
          display_name?: string | null
          home_place_geoid?: string | null
          id?: string
          receipt_counted_emails?: boolean
          updated_at?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_home_place_geoid_fkey"
            columns: ["home_place_geoid"]
            isOneToOne: false
            referencedRelation: "us_places"
            referencedColumns: ["geoid"]
          },
        ]
      }
      ranking_weights: {
        Row: {
          bonus_edit_30d: number
          bonus_edit_90d: number
          bonus_tier_certified: number
          bonus_tier_claimed: number
          bonus_tier_verified: number
          good_rating_floor: number
          good_review_multiplier: number
          id: number
          poor_review_multiplier: number
          updated_at: string
          view_daily_cap: number
          weight_owner_reply: number
          weight_review: number
          weight_save: number
          weight_view: number
          window_days: number
        }
        ComputedFields: never
        Insert: {
          bonus_edit_30d?: number
          bonus_edit_90d?: number
          bonus_tier_certified?: number
          bonus_tier_claimed?: number
          bonus_tier_verified?: number
          good_rating_floor?: number
          good_review_multiplier?: number
          id?: number
          poor_review_multiplier?: number
          updated_at?: string
          view_daily_cap?: number
          weight_owner_reply?: number
          weight_review?: number
          weight_save?: number
          weight_view?: number
          window_days?: number
        }
        Update: {
          bonus_edit_30d?: number
          bonus_edit_90d?: number
          bonus_tier_certified?: number
          bonus_tier_claimed?: number
          bonus_tier_verified?: number
          good_rating_floor?: number
          good_review_multiplier?: number
          id?: number
          poor_review_multiplier?: number
          updated_at?: string
          view_daily_cap?: number
          weight_owner_reply?: number
          weight_review?: number
          weight_save?: number
          weight_view?: number
          window_days?: number
        }
        Relationships: []
      }
      rate_limit_counters: {
        Row: {
          bucket: string
          hits: number
          key_hash: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hits?: number
          key_hash: string
          window_start: string
        }
        Update: {
          bucket?: string
          hits?: number
          key_hash?: string
          window_start?: string
        }
        Relationships: []
      }
      receipt_uploads: {
        Row: {
          aggregate_opt_out: boolean
          amount_cents: number
          client_idempotency_key: string
          created_at: string
          file_path: string | null
          id: string
          listing_id: string | null
          notes: string | null
          owner_notified_at: string | null
          purchase_date: string
          raw_business_name: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          status: string
          updated_at: string
          user_id: string
          verified_by_role: string | null
        }
        ComputedFields: never
        Insert: {
          aggregate_opt_out?: boolean
          amount_cents: number
          client_idempotency_key: string
          created_at?: string
          file_path?: string | null
          id?: string
          listing_id?: string | null
          notes?: string | null
          owner_notified_at?: string | null
          purchase_date: string
          raw_business_name?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: string
          updated_at?: string
          user_id: string
          verified_by_role?: string | null
        }
        Update: {
          aggregate_opt_out?: boolean
          amount_cents?: number
          client_idempotency_key?: string
          created_at?: string
          file_path?: string | null
          id?: string
          listing_id?: string | null
          notes?: string | null
          owner_notified_at?: string | null
          purchase_date?: string
          raw_business_name?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: string
          updated_at?: string
          user_id?: string
          verified_by_role?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "receipt_uploads_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      refunds: {
        Row: {
          amount_cents: number
          created_at: string
          created_by: string | null
          dispute_fee_cents: number
          error: string | null
          finished_at: string | null
          goods_cents: number
          id: string
          items: NonNullable<Json>
          order_id: string
          owed_cents: number
          reason: string | null
          recovered_cents: number
          recovered_from_seller: boolean | null
          reduced_cents: number
          request_key: string
          reversed_cents: number
          seller_order_id: string
          seller_pays: boolean
          source: string
          status: string
          stripe_refund_id: string | null
          tax_cents: number
          transfer_reversal_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          created_by?: string | null
          dispute_fee_cents?: number
          error?: string | null
          finished_at?: string | null
          goods_cents: number
          id?: string
          items?: NonNullable<Json>
          order_id: string
          owed_cents?: number
          reason?: string | null
          recovered_cents?: number
          recovered_from_seller?: never
          reduced_cents?: number
          request_key: string
          reversed_cents?: number
          seller_order_id: string
          seller_pays?: boolean
          source: string
          status?: string
          stripe_refund_id?: string | null
          tax_cents?: number
          transfer_reversal_id?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string
          created_by?: string | null
          dispute_fee_cents?: number
          error?: string | null
          finished_at?: string | null
          goods_cents?: number
          id?: string
          items?: NonNullable<Json>
          order_id?: string
          owed_cents?: number
          reason?: string | null
          recovered_cents?: number
          recovered_from_seller?: never
          reduced_cents?: number
          request_key?: string
          reversed_cents?: number
          seller_order_id?: string
          seller_pays?: boolean
          source?: string
          status?: string
          stripe_refund_id?: string | null
          tax_cents?: number
          transfer_reversal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "refunds_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refunds_seller_order_id_fkey"
            columns: ["seller_order_id"]
            isOneToOne: false
            referencedRelation: "seller_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      retail_chains: {
        Row: {
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          name: string
          slug: string
        }
        Update: {
          name?: string
          slug?: string
        }
        Relationships: []
      }
      review_criteria: {
        Row: {
          applies_to: string
          created_at: string
          display_order: number
          id: string
          is_active: boolean
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          applies_to?: string
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
          slug: string
        }
        Update: {
          applies_to?: string
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
        }
        Relationships: []
      }
      review_ratings: {
        Row: {
          created_at: string
          criterion_id: string
          rating: number
          review_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criterion_id: string
          rating: number
          review_id: string
        }
        Update: {
          created_at?: string
          criterion_id?: string
          rating?: number
          review_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_ratings_criterion_id_fkey"
            columns: ["criterion_id"]
            isOneToOne: false
            referencedRelation: "review_criteria"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_ratings_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          body: string | null
          created_at: string
          id: string
          is_verified_purchase: boolean
          listing_id: string
          owner_responded_at: string | null
          owner_response: string | null
          published_at: string | null
          rating: number
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewer_user_id: string | null
          status: string
          title: string | null
          updated_at: string
          visit_date: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          is_verified_purchase?: boolean
          listing_id: string
          owner_responded_at?: string | null
          owner_response?: string | null
          published_at?: string | null
          rating: number
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_user_id?: string | null
          status?: string
          title?: string | null
          updated_at?: string
          visit_date?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          is_verified_purchase?: boolean
          listing_id?: string
          owner_responded_at?: string | null
          owner_response?: string | null
          published_at?: string | null
          rating?: number
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_user_id?: string | null
          status?: string
          title?: string | null
          updated_at?: string
          visit_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reviews_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_list_items: {
        Row: {
          created_at: string
          list_id: string
          save_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          list_id: string
          save_id: string
        }
        Update: {
          created_at?: string
          list_id?: string
          save_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_list_items_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "saved_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_list_items_save_id_fkey"
            columns: ["save_id"]
            isOneToOne: false
            referencedRelation: "saves"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_lists: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      saves: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saves_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      search_events: {
        Row: {
          city_id: string | null
          clicked_listing_id: string | null
          clicked_result_position: number | null
          created_at: string
          filters: NonNullable<Json>
          id: string
          query: string
          result_count: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          city_id?: string | null
          clicked_listing_id?: string | null
          clicked_result_position?: number | null
          created_at?: string
          filters?: NonNullable<Json>
          id?: string
          query: string
          result_count: number
          user_id?: string | null
        }
        Update: {
          city_id?: string | null
          clicked_listing_id?: string | null
          clicked_result_position?: number | null
          created_at?: string
          filters?: NonNullable<Json>
          id?: string
          query?: string
          result_count?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "search_events_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "search_events_clicked_listing_id_fkey"
            columns: ["clicked_listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_accounts: {
        Row: {
          agreement_accepted_at: string | null
          agreement_accepted_by: string | null
          agreement_version: string | null
          charges_enabled: boolean
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          deauthorized_at: string | null
          details_submitted: boolean
          disabled_reason: string | null
          id: string
          inform_certified_at: string | null
          inform_checked_at: string | null
          inform_details: Json | null
          inform_required_at: string | null
          inform_status: string
          inform_verified_at: string | null
          listing_id: string
          payouts_enabled: boolean
          payouts_ready_at: string | null
          requirements: NonNullable<Json>
          return_note: string | null
          return_policy: string | null
          revenue_12m_cents: number
          sales_12m_count: number
          shop_about: string | null
          stripe_account_id: string | null
          updated_at: string
          vacation_mode: boolean
          vacation_note: string | null
          vacation_started_at: string | null
        }
        ComputedFields: never
        Insert: {
          agreement_accepted_at?: string | null
          agreement_accepted_by?: string | null
          agreement_version?: string | null
          charges_enabled?: boolean
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          deauthorized_at?: string | null
          details_submitted?: boolean
          disabled_reason?: string | null
          id?: string
          inform_certified_at?: string | null
          inform_checked_at?: string | null
          inform_details?: Json | null
          inform_required_at?: string | null
          inform_status?: string
          inform_verified_at?: string | null
          listing_id: string
          payouts_enabled?: boolean
          payouts_ready_at?: string | null
          requirements?: NonNullable<Json>
          return_note?: string | null
          return_policy?: string | null
          revenue_12m_cents?: number
          sales_12m_count?: number
          shop_about?: string | null
          stripe_account_id?: string | null
          updated_at?: string
          vacation_mode?: boolean
          vacation_note?: string | null
          vacation_started_at?: string | null
        }
        Update: {
          agreement_accepted_at?: string | null
          agreement_accepted_by?: string | null
          agreement_version?: string | null
          charges_enabled?: boolean
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          deauthorized_at?: string | null
          details_submitted?: boolean
          disabled_reason?: string | null
          id?: string
          inform_certified_at?: string | null
          inform_checked_at?: string | null
          inform_details?: Json | null
          inform_required_at?: string | null
          inform_status?: string
          inform_verified_at?: string | null
          listing_id?: string
          payouts_enabled?: boolean
          payouts_ready_at?: string | null
          requirements?: NonNullable<Json>
          return_note?: string | null
          return_policy?: string | null
          revenue_12m_cents?: number
          sales_12m_count?: number
          shop_about?: string | null
          stripe_account_id?: string | null
          updated_at?: string
          vacation_mode?: boolean
          vacation_note?: string | null
          vacation_started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "seller_accounts_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_holdbacks: {
        Row: {
          attempts: number
          created_at: string
          error: string | null
          held_cents: number
          id: string
          listing_id: string
          order_id: string
          recovered_cents: number
          released_at: string | null
          retry_at: string | null
          seller_order_id: string
          settled_at: string | null
          status: string
          transfer_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          error?: string | null
          held_cents: number
          id?: string
          listing_id: string
          order_id: string
          recovered_cents?: number
          released_at?: string | null
          retry_at?: string | null
          seller_order_id: string
          settled_at?: string | null
          status?: string
          transfer_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          error?: string | null
          held_cents?: number
          id?: string
          listing_id?: string
          order_id?: string
          recovered_cents?: number
          released_at?: string | null
          retry_at?: string | null
          seller_order_id?: string
          settled_at?: string | null
          status?: string
          transfer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "seller_holdbacks_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_holdbacks_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_holdbacks_seller_order_id_fkey"
            columns: ["seller_order_id"]
            isOneToOne: true
            referencedRelation: "seller_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_orders: {
        Row: {
          cancel_reason: string | null
          canceled_at: string | null
          carrier: string | null
          created_at: string
          delay_notice_sent_at: string | null
          delivered_at: string | null
          fee_bps: number
          fee_cents: number
          fulfillment_status: string
          id: string
          items_cents: number
          listing_id: string
          offset_applied_at: string | null
          offset_cents: number
          order_id: string
          refund_id: string | null
          refunded_cents: number
          release_after: string | null
          reminder_sent_at: string | null
          revised_ship_by: string | null
          ship_by: string | null
          shipped_at: string | null
          shipping_cents: number
          stripe_fee_share_cents: number
          tax_cents: number
          tracking_number: string | null
          transfer_amount_cents: number
          transfer_attempts: number
          transfer_error: string | null
          transfer_id: string | null
          transfer_retry_at: string | null
          transfer_status: string
          transferred_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          canceled_at?: string | null
          carrier?: string | null
          created_at?: string
          delay_notice_sent_at?: string | null
          delivered_at?: string | null
          fee_bps: number
          fee_cents: number
          fulfillment_status?: string
          id?: string
          items_cents: number
          listing_id: string
          offset_applied_at?: string | null
          offset_cents?: number
          order_id: string
          refund_id?: string | null
          refunded_cents?: number
          release_after?: string | null
          reminder_sent_at?: string | null
          revised_ship_by?: string | null
          ship_by?: string | null
          shipped_at?: string | null
          shipping_cents?: number
          stripe_fee_share_cents?: number
          tax_cents?: number
          tracking_number?: string | null
          transfer_amount_cents?: number
          transfer_attempts?: number
          transfer_error?: string | null
          transfer_id?: string | null
          transfer_retry_at?: string | null
          transfer_status?: string
          transferred_at?: string | null
          updated_at?: string
        }
        Update: {
          cancel_reason?: string | null
          canceled_at?: string | null
          carrier?: string | null
          created_at?: string
          delay_notice_sent_at?: string | null
          delivered_at?: string | null
          fee_bps?: number
          fee_cents?: number
          fulfillment_status?: string
          id?: string
          items_cents?: number
          listing_id?: string
          offset_applied_at?: string | null
          offset_cents?: number
          order_id?: string
          refund_id?: string | null
          refunded_cents?: number
          release_after?: string | null
          reminder_sent_at?: string | null
          revised_ship_by?: string | null
          ship_by?: string | null
          shipped_at?: string | null
          shipping_cents?: number
          stripe_fee_share_cents?: number
          tax_cents?: number
          tracking_number?: string | null
          transfer_amount_cents?: number
          transfer_attempts?: number
          transfer_error?: string | null
          transfer_id?: string | null
          transfer_retry_at?: string | null
          transfer_status?: string
          transferred_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_orders_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_status: {
        Row: {
          approved_count: number
          created_at: string
          late_count: number
          listing_id: string
          selling_since: string | null
          strikes: number
          suspended_at: string | null
          suspended_reason: string | null
          transfers_frozen_at: string | null
          transfers_frozen_reason: string | null
          trust: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_count?: number
          created_at?: string
          late_count?: number
          listing_id: string
          selling_since?: string | null
          strikes?: number
          suspended_at?: string | null
          suspended_reason?: string | null
          transfers_frozen_at?: string | null
          transfers_frozen_reason?: string | null
          trust?: string
          updated_at?: string
        }
        Update: {
          approved_count?: number
          created_at?: string
          late_count?: number
          listing_id?: string
          selling_since?: string | null
          strikes?: number
          suspended_at?: string | null
          suspended_reason?: string | null
          transfers_frozen_at?: string | null
          transfers_frozen_reason?: string | null
          trust?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_status_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_strikes: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          reason: string | null
          removed_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          reason?: string | null
          removed_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          reason?: string | null
          removed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "seller_strikes_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          created_at: string
          description: string | null
          display_order: number
          group_label: string | null
          id: string
          is_featured: boolean
          listing_id: string
          name: string
          price_display: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          display_order?: number
          group_label?: string | null
          id?: string
          is_featured?: boolean
          listing_id: string
          name: string
          price_display?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          display_order?: number
          group_label?: string | null
          id?: string
          is_featured?: boolean
          listing_id?: string
          name?: string
          price_display?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "services_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_profiles: {
        Row: {
          additional_item_cents: number
          base_cents: number
          created_at: string
          free_over_cents: number | null
          id: string
          is_default: boolean
          listing_id: string
          name: string
          processing_days_max: number
          processing_days_min: number
          ships_to: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          additional_item_cents?: number
          base_cents?: number
          created_at?: string
          free_over_cents?: number | null
          id?: string
          is_default?: boolean
          listing_id: string
          name: string
          processing_days_max?: number
          processing_days_min?: number
          ships_to?: string[]
          updated_at?: string
        }
        Update: {
          additional_item_cents?: number
          base_cents?: number
          created_at?: string
          free_over_cents?: number | null
          id?: string
          is_default?: boolean
          listing_id?: string
          name?: string
          processing_days_max?: number
          processing_days_min?: number
          ships_to?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipping_profiles_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      shopper_stores: {
        Row: {
          created_at: string
          profile_id: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          profile_id: string
          store_id: string
        }
        Update: {
          created_at?: string
          profile_id?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopper_stores_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopper_stores_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_lists: {
        Row: {
          created_at: string
          id: string
          items: Json
          last_shopped_at: string | null
          alert_snapshot: Json | null
          last_snapshot: Json | null
          name: string
          profile_id: string
          remind: boolean
          repeat_day: number | null
          repeat_label: string | null
          seen_at: string | null
          seen_snapshot: Json | null
          source: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          items: Json
          last_shopped_at?: string | null
          alert_snapshot?: Json | null
          last_snapshot?: Json | null
          name: string
          profile_id: string
          remind?: boolean
          repeat_day?: number | null
          repeat_label?: string | null
          seen_at?: string | null
          seen_snapshot?: Json | null
          source?: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          items?: Json
          last_shopped_at?: string | null
          alert_snapshot?: Json | null
          last_snapshot?: Json | null
          name?: string
          profile_id?: string
          remind?: boolean
          repeat_day?: number | null
          repeat_label?: string | null
          seen_at?: string | null
          seen_snapshot?: Json | null
          source?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_lists_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      spend_events: {
        Row: {
          aggregate_opt_out: boolean
          amount_cents: number
          city_id: string | null
          created_at: string
          id: string
          listing_id: string | null
          purchase_date: string
          receipt_upload_id: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          aggregate_opt_out?: boolean
          amount_cents: number
          city_id?: string | null
          created_at?: string
          id?: string
          listing_id?: string | null
          purchase_date: string
          receipt_upload_id?: string | null
          source?: string
        }
        Update: {
          aggregate_opt_out?: boolean
          amount_cents?: number
          city_id?: string | null
          created_at?: string
          id?: string
          listing_id?: string | null
          purchase_date?: string
          receipt_upload_id?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "spend_events_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spend_events_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spend_events_receipt_upload_id_fkey"
            columns: ["receipt_upload_id"]
            isOneToOne: false
            referencedRelation: "receipt_uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      sponsor_campaigns: {
        Row: {
          budget_cents: number | null
          campaign_type: string
          contact_email: string
          created_at: string
          ends_at: string | null
          id: string
          notes: string | null
          sponsor_name: string
          starts_at: string | null
          status: string
          target_cities: string[] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          budget_cents?: number | null
          campaign_type: string
          contact_email: string
          created_at?: string
          ends_at?: string | null
          id?: string
          notes?: string | null
          sponsor_name: string
          starts_at?: string | null
          status?: string
          target_cities?: string[] | null
          updated_at?: string
        }
        Update: {
          budget_cents?: number | null
          campaign_type?: string
          contact_email?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          notes?: string | null
          sponsor_name?: string
          starts_at?: string | null
          status?: string
          target_cities?: string[] | null
          updated_at?: string
        }
        Relationships: []
      }
      sponsored_placements: {
        Row: {
          category_id: string | null
          city_id: string | null
          created_at: string
          ends_at: string | null
          id: string
          listing_id: string
          placement_type: string
          placement_zone: string | null
          position: number | null
          price_cents: number | null
          starts_at: string | null
          status: string
          stripe_payment_intent_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          city_id?: string | null
          created_at?: string
          ends_at?: string | null
          id?: string
          listing_id: string
          placement_type: string
          placement_zone?: string | null
          position?: number | null
          price_cents?: number | null
          starts_at?: string | null
          status?: string
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          city_id?: string | null
          created_at?: string
          ends_at?: string | null
          id?: string
          listing_id?: string
          placement_type?: string
          placement_zone?: string | null
          position?: number | null
          price_cents?: number | null
          starts_at?: string | null
          status?: string
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sponsored_placements_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sponsored_placements_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sponsored_placements_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      states: {
        Row: {
          code: string
          country: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          country?: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          code?: string
          country?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      stock_events: {
        Row: {
          created_at: string
          id: string
          processed_at: string | null
          product_id: string
          variant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          processed_at?: string | null
          product_id: string
          variant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          processed_at?: string | null
          product_id?: string
          variant_id?: string
        }
        Relationships: []
      }
      stock_reservations: {
        Row: {
          checkout_session_id: string | null
          committed_at: string | null
          created_at: string
          expires_at: string
          id: string
          quantity: number
          released_at: string | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          checkout_session_id?: string | null
          committed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          quantity: number
          released_at?: string | null
          variant_id: string
        }
        Update: {
          checkout_session_id?: string | null
          committed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          quantity?: number
          released_at?: string | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_reservations_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stockists: {
        Row: {
          brand_updated_at: string | null
          created_at: string
          directory_product_id: string | null
          id: string
          marketplace_product_id: string | null
          reported_missing_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          status: string
          store_id: string
          submitted_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_updated_at?: string | null
          created_at?: string
          directory_product_id?: string | null
          id?: string
          marketplace_product_id?: string | null
          reported_missing_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source: string
          status?: string
          store_id: string
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          brand_updated_at?: string | null
          created_at?: string
          directory_product_id?: string | null
          id?: string
          marketplace_product_id?: string | null
          reported_missing_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: string
          store_id?: string
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stockists_directory_product_id_fkey"
            columns: ["directory_product_id"]
            isOneToOne: false
            referencedRelation: "directory_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stockists_marketplace_product_id_fkey"
            columns: ["marketplace_product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stockists_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          address: string | null
          banner: string | null
          city: string | null
          created_at: string
          created_by: string | null
          id: string
          kind: string
          lat: number | null
          lng: number | null
          match_key: string | null
          name: string
          state: string | null
          status: string
          updated_at: string
          updated_by: string | null
          url: string | null
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          banner?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          lat?: number | null
          lng?: number | null
          match_key?: string | null
          name: string
          state?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          url?: string | null
          zip?: string | null
        }
        Update: {
          address?: string | null
          banner?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          lat?: number | null
          lng?: number | null
          match_key?: string | null
          name?: string
          state?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          url?: string | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stores_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stores_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_events_processed: {
        Row: {
          event_type: string
          id: string
          processed_at: string
          stripe_event_id: string
        }
        ComputedFields: never
        Insert: {
          event_type: string
          id?: string
          processed_at?: string
          stripe_event_id: string
        }
        Update: {
          event_type?: string
          id?: string
          processed_at?: string
          stripe_event_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          canceled_at: string | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          listing_id: string | null
          plan_id: string | null
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          listing_id?: string | null
          plan_id?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          listing_id?: string | null
          plan_id?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          slug: string
          updated_at: string
          usage_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          slug: string
          updated_at?: string
          usage_count?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          updated_at?: string
          usage_count?: number
        }
        Relationships: []
      }
      tester_invites: {
        Row: {
          created_at: string
          created_by: string | null
          email: string | null
          expires_at: string
          first_used_at: string | null
          id: string
          kind: string
          label: string
          last_used_at: string | null
          listing_id: string | null
          max_uses: number
          revoked_at: string | null
          tester_user_id: string | null
          token_hash: string
          updated_at: string
          use_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string
          first_used_at?: string | null
          id?: string
          kind: string
          label: string
          last_used_at?: string | null
          listing_id?: string | null
          max_uses?: number
          revoked_at?: string | null
          tester_user_id?: string | null
          token_hash: string
          updated_at?: string
          use_count?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string
          first_used_at?: string | null
          id?: string
          kind?: string
          label?: string
          last_used_at?: string | null
          listing_id?: string | null
          max_uses?: number
          revoked_at?: string | null
          tester_user_id?: string | null
          token_hash?: string
          updated_at?: string
          use_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "tester_invites_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      tour_enrollments: {
        Row: {
          completed_at: string | null
          created_at: string
          ended_at: string | null
          id: string
          invited_by: string | null
          is_owner: boolean
          listing_id: string | null
          rail_closed_at: string | null
          started_at: string
          stripe_checkout_session_id: string | null
          stripe_subscription_schedule_id: string | null
          tester_number: number
          tester_user_id: string
          trial_granted_at: string | null
          updated_at: string
          upgrade_reminder_sent_at: string | null
          upgrade_trial_ends_at: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          ended_at?: string | null
          id?: string
          invited_by?: string | null
          is_owner?: boolean
          listing_id?: string | null
          rail_closed_at?: string | null
          started_at?: string
          stripe_checkout_session_id?: string | null
          stripe_subscription_schedule_id?: string | null
          tester_number: number
          tester_user_id: string
          trial_granted_at?: string | null
          updated_at?: string
          upgrade_reminder_sent_at?: string | null
          upgrade_trial_ends_at?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          ended_at?: string | null
          id?: string
          invited_by?: string | null
          is_owner?: boolean
          listing_id?: string | null
          rail_closed_at?: string | null
          started_at?: string
          stripe_checkout_session_id?: string | null
          stripe_subscription_schedule_id?: string | null
          tester_number?: number
          tester_user_id?: string
          trial_granted_at?: string | null
          updated_at?: string
          upgrade_reminder_sent_at?: string | null
          upgrade_trial_ends_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tour_enrollments_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      tour_step_completions: {
        Row: {
          completed_at: string
          created_at: string
          enrollment_id: string
          id: string
          reflected_at: string | null
          reflection: string | null
          step_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          created_at?: string
          enrollment_id: string
          id?: string
          reflected_at?: string | null
          reflection?: string | null
          step_key: string
          updated_at?: string
        }
        Update: {
          completed_at?: string
          created_at?: string
          enrollment_id?: string
          id?: string
          reflected_at?: string | null
          reflection?: string | null
          step_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tour_step_completions_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "tour_enrollments"
            referencedColumns: ["id"]
          },
        ]
      }
      us_places: {
        Row: {
          geoid: string
          label: string
          land_sq_mi: number
          lat: number
          lng: number
          name: string
          population: number | null
          search: string
          state_code: string
        }
        ComputedFields: never
        Insert: {
          geoid: string
          label: string
          land_sq_mi?: number
          lat: number
          lng: number
          name: string
          population?: number | null
          search: string
          state_code: string
        }
        Update: {
          geoid?: string
          label?: string
          land_sq_mi?: number
          lat?: number
          lng?: number
          name?: string
          population?: number | null
          search?: string
          state_code?: string
        }
        Relationships: []
      }
      us_zips: {
        Row: {
          lat: number
          lng: number
          zip: string
        }
        ComputedFields: never
        Insert: {
          lat: number
          lng: number
          zip: string
        }
        Update: {
          lat?: number
          lng?: number
          zip?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          listing_id: string | null
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          listing_id?: string | null
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          listing_id?: string | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      marketplace_purchasable_products: {
        Row: {
          category_id: string | null
          compare_at_price_cents: number | null
          cover_image_url: string | null
          created_at: string | null
          department: string | null
          description: string | null
          global_slug: string | null
          id: string | null
          in_stock_variant_count: number | null
          listing_id: string | null
          min_price_cents: number | null
          name: string | null
          price_display_text: string | null
          product_kind: string | null
          product_type: string | null
          restricted_category: string | null
          return_policy_days: number | null
          return_policy_note: string | null
          shipping_options: string | null
          shipping_profile_id: string | null
          ships_to_override: string[] | null
          slug: string | null
          tags: string[] | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          compare_at_price_cents?: number | null
          cover_image_url?: string | null
          created_at?: string | null
          department?: string | null
          description?: string | null
          global_slug?: string | null
          id?: string | null
          in_stock_variant_count?: never
          listing_id?: string | null
          min_price_cents?: never
          name?: string | null
          price_display_text?: string | null
          product_kind?: string | null
          product_type?: string | null
          restricted_category?: string | null
          return_policy_days?: number | null
          return_policy_note?: string | null
          shipping_options?: string | null
          shipping_profile_id?: string | null
          ships_to_override?: string[] | null
          slug?: string | null
          tags?: string[] | null
          updated_at?: string | null
        }
        Update: {
          category_id?: string | null
          compare_at_price_cents?: number | null
          cover_image_url?: string | null
          created_at?: string | null
          department?: string | null
          description?: string | null
          global_slug?: string | null
          id?: string | null
          in_stock_variant_count?: never
          listing_id?: string | null
          min_price_cents?: never
          name?: string | null
          price_display_text?: string | null
          product_kind?: string | null
          product_type?: string | null
          restricted_category?: string | null
          return_policy_days?: number | null
          return_policy_note?: string | null
          shipping_options?: string | null
          shipping_profile_id?: string | null
          ships_to_override?: string[] | null
          slug?: string | null
          tags?: string[] | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_products_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mp_shipping_profile_fk"
            columns: ["shipping_profile_id", "listing_id"]
            isOneToOne: false
            referencedRelation: "shipping_profiles"
            referencedColumns: ["id", "listing_id"]
          },
        ]
      }
    }
    Functions: {
      account_can_post: { Args: { p_user_id: string }; Returns: boolean }
      activity_decay: {
        Args: { p_at: string; p_window_days: number }
        Returns: number
      }
      admin_ban_account: {
        Args: {
          p_admin_id: string
          p_note: string
          p_queue_item_id: string
          p_reason_code: string
          p_user_id: string
        }
        Returns: string
      }
      admin_end_sessions: { Args: { p_user_id: string }; Returns: number }
      admin_hide_page: {
        Args: {
          p_admin_id: string
          p_listing_id: string
          p_mark: boolean
          p_note: string
          p_reason: string
        }
        Returns: string
      }
      admin_lift_standing: {
        Args: { p_admin_id: string; p_note: string; p_user_id: string }
        Returns: string
      }
      admin_page_hide: {
        Args: { p_listing_id: string }
        Returns: {
          hidden_at: string
          marked: boolean
          note: string
          reason: string
        }[]
      }
      admin_put_back_page: {
        Args: { p_admin_id: string; p_listing_id: string; p_reason: string }
        Returns: string
      }
      admin_restrict_account: {
        Args: {
          p_admin_id: string
          p_note: string
          p_queue_item_id: string
          p_reason_code: string
          p_user_id: string
        }
        Returns: string
      }
      admin_standing_appeal_received: {
        Args: { p_admin_id: string; p_user_id: string }
        Returns: string
      }
      aggregate_entity_analytics: {
        Args: { target_date?: string }
        Returns: Json
      }
      apply_seller_holdback: {
        Args: { p_seller_order_id: string }
        Returns: number
      }
      apply_seller_offset: {
        Args: { p_seller_order_id: string }
        Returns: number
      }
      auto_grant_certified: { Args: Record<PropertyKey, never>; Returns: Json }
      award_weekly_featured: {
        Args: {
          p_buckets: Json
          p_excluded_types?: string[]
          p_week_start: string
        }
        Returns: {
          bucket: string
          featured: boolean
          listing_id: string
          score: number
        }[]
      }
      approve_directory_brand_claim: {
        Args: { p_admin_id: string; p_claim_id: string }
        Returns: string
      }
      begin_refund: {
        Args: {
          p_created_by: string
          p_dispute_fee: number
          p_goods_cents: number
          p_items: Json
          p_reason: string
          p_request_key: string
          p_seller_order_id: string
          p_seller_pays: boolean
          p_source: string
          p_tax_cents: number
        }
        Returns: string
      }
      build_listing_search_vector: {
        Args: {
          p_category_id: string
          p_city_id: string
          p_description: string
          p_listing_id: string
          p_name: string
          p_service_area: string
          p_tagline: string
        }
        Returns: unknown
      }
      cancel_pending_order: { Args: { p_session: string }; Returns: boolean }
      cancel_seller_order: {
        Args: {
          p_reason: string
          p_refund_id: string
          p_refunded_cents: number
          p_seller_order_id: string
        }
        Returns: boolean
      }
      check_rate_limit: {
        Args: {
          p_bucket: string
          p_key_hash: string
          p_limit: number
          p_window_seconds: number
        }
        Returns: boolean
      }
      commit_reservation: { Args: { p_session: string }; Returns: number }
      facet_counts: {
        Args: {
          p_attribute_values?: string[]
          p_category_id?: string
          p_city_id?: string
          p_entity_type?: string
          p_has_deals?: boolean
          p_include_jobs?: boolean
          p_lat?: number
          p_levels?: string[]
          p_lng?: number
          p_location_type?: string
          p_location_types?: string[]
          p_open_now?: boolean
          p_open_to_partnerships?: boolean
          p_platforms?: string[]
          p_price_ranges?: string[]
          p_q?: string
          p_radius_miles?: number
          p_stockist_zip?: string
          p_trust_tier?: string
          p_type_category_ids?: string[]
          p_type_location_types?: string[]
        }
        Returns: {
          facet_count: number
          facet_key: string
          facet_kind: string
        }[]
      }
      fail_refund: {
        Args: { p_error: string; p_refund_id: string }
        Returns: boolean
      }
      find_auth_user_id_by_email: { Args: { p_email: string }; Returns: string }
      finish_refund: {
        Args: {
          p_refund_id: string
          p_reversal_id: string
          p_reversed_cents: number
          p_stripe_refund_id: string
        }
        Returns: Json
      }
      get_top_listings_by_views: {
        Args: { days_back?: number; limit_n?: number }
        Returns: {
          city_name: string
          listing_id: string
          listing_name: string
          total_views: number
        }[]
      }
      get_top_search_queries: {
        Args: { days_back?: number; limit_n?: number }
        Returns: {
          avg_results: number
          query: string
          search_count: number
        }[]
      }
      grant_downloads: { Args: { p_order_id: string }; Returns: number }
      has_role: { Args: { p_role: string }; Returns: boolean }
      haversine_miles: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_open_now: { Args: { p_listing_id: string }; Returns: boolean }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      listing_cuisine_text: { Args: { p_listing_id: string }; Returns: string }
      listing_embedding_text: {
        Args: { p_listing_id: string }
        Returns: string
      }
      listing_embeddings_pending: {
        Args: { p_limit?: number; p_model: string }
        Returns: {
          content: string
          content_hash: string
          listing_id: string
        }[]
      }
      listing_embeddings_prune: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      listing_place_text: {
        Args: { p_city_id: string; p_listing_id: string }
        Returns: string
      }
      mark_order_paid: {
        Args: { p_order_id: string; p_payload: Json }
        Returns: boolean
      }
      mark_part_transferred: {
        Args: {
          p_at: string
          p_seller_order_id: string
          p_sent_cents: number
          p_transfer_id: string
        }
        Returns: string
      }
      marketplace_product_is_purchasable: {
        Args: { p_product_id: string }
        Returns: boolean
      }
      marketplace_product_media_ready: {
        Args: { p_product_id: string }
        Returns: boolean
      }
      marketplace_seller_disclosure: {
        Args: { p_listing_id: string }
        Returns: Json
      }
      marketplace_variant_in_stock: {
        Args: { p_variant_id: string }
        Returns: boolean
      }
      messaging_restricted: { Args: { p_listing_id: string }; Returns: boolean }
      nearest_us_place: {
        Args: { p_lat: number; p_lng: number }
        Returns: {
          geoid: string
          label: string
          name: string
          state_code: string
        }[]
      }
      open_order_case: {
        Args: {
          p_kind: string
          p_note: string
          p_photos: string[]
          p_respond_by: string
          p_seller_order_id: string
        }
        Returns: string
      }
      owned_listing_video_count: {
        Args: { p_listing_id: string }
        Returns: number
      }
      owner_listing_insights: {
        Args: { p_listing_id: string; p_since: string; p_until: string }
        Returns: {
          clicks: number
          item_id: string
          item_kind: string
          item_name: string
          views: number
        }[]
      }
      owner_page_cap: { Args: { p_owner: string }; Returns: number }
      owns_entity: { Args: { p_entity_id: string }; Returns: boolean }
      owns_listing: { Args: { p_listing_id: string }; Returns: boolean }
      plan_coverable: { Args: { p_entity_type: string }; Returns: boolean }
      plan_page_cap: { Args: { p_plan: string }; Returns: number }
      plan_rank: { Args: { p_plan: string }; Returns: number }
      prune_launch_subscribe_attempts: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      prune_rate_limit_counters: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      purge_search_events: { Args: Record<PropertyKey, never>; Returns: number }
      redeem_tester_invite: {
        Args: { p_token_hash: string }
        Returns: {
          created_by: string
          email: string
          id: string
          kind: string
          listing_id: string
          tester_user_id: string
        }[]
      }
      refresh_activity_scores: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      release_reservation: { Args: { p_session: string }; Returns: number }
      release_seller_holdback: {
        Args: { p_at: string; p_holdback_id: string; p_transfer_id: string }
        Returns: boolean
      }
      reserve_stock: {
        Args: { p_expires: string; p_lines: Json; p_session: string }
        Returns: number
      }
      reset_download_grant: { Args: { p_grant_id: string }; Returns: boolean }
      review_author_names: {
        Args: { p_listing_id: string }
        Returns: {
          reviewer_user_id: string
          short_name: string
        }[]
      }
      search_listings_faceted: {
        Args: {
          p_attribute_values?: string[]
          p_category_id?: string
          p_city_id?: string
          p_entity_type?: string
          p_has_deals?: boolean
          p_include_jobs?: boolean
          p_lat?: number
          p_levels?: string[]
          p_limit?: number
          p_lng?: number
          p_location_type?: string
          p_location_types?: string[]
          p_offset?: number
          p_open_now?: boolean
          p_open_to_partnerships?: boolean
          p_ownership_label?: string
          p_platforms?: string[]
          p_price_ranges?: string[]
          p_q?: string
          p_radius_miles?: number
          p_sort?: string
          p_stockist_zip?: string
          p_trust_tier?: string
          p_type_category_ids?: string[]
          p_type_location_types?: string[]
        }
        Returns: {
          id: string
          total_count: number
        }[]
      }
      search_listings_semantic: {
        Args: {
          p_city_id?: string
          p_embedding: string
          p_limit?: number
          p_min_similarity?: number
          p_model: string
        }
        Returns: {
          listing_id: string
          similarity: number
        }[]
      }
      search_name_key: { Args: { p_text: string }; Returns: string }
      search_prefix_tsquery: {
        Args: { p_q: string; p_weights: string }
        Returns: unknown
      }
      search_query_name_key: { Args: { p_q: string }; Returns: string }
      search_unaccent: { Args: { "": string }; Returns: string }
      search_web_tsquery: { Args: { p_q: string }; Returns: unknown }
      seller_add_strike: {
        Args: { p_listing_id: string; p_reason: string }
        Returns: {
          strikes: number
          suspended_now: boolean
        }[]
      }
      seller_clear_strikes: {
        Args: { p_listing_id: string }
        Returns: {
          strikes: number
          was_suspended: boolean
        }[]
      }
      seller_holdbacks_due: {
        Args: { p_now: string }
        Returns: {
          attempts: number
          id: string
          listing_id: string
          order_id: string
          seller_order_id: string
        }[]
      }
      seller_is_new: {
        Args: { p_except?: string; p_listing_id: string }
        Returns: boolean
      }
      seller_live_strikes: {
        Args: { p_listing_ids?: string[] }
        Returns: {
          listing_id: string
          strikes: number
        }[]
      }
      seller_open_problems: {
        Args: { p_listing_ids?: string[] }
        Returns: {
          hold_cents: number
          listing_id: string
          open_count: number
        }[]
      }
      seller_order_ship_to: {
        Args: { p_seller_order_id: string }
        Returns: {
          shipping_address: Json
          shipping_name: string
        }[]
      }
      seller_record_approval: {
        Args: { p_listing_id: string }
        Returns: {
          approved_count: number
          trust: string
        }[]
      }
      sellers_new: {
        Args: { p_listing_ids: string[] }
        Returns: {
          listing_id: string
        }[]
      }
      set_order_hold: {
        Args: { p_hold: boolean; p_order_id: string; p_reason: string }
        Returns: number
      }
      set_plan_page_coverage: {
        Args: { p_add?: string[]; p_owner: string; p_remove?: string[] }
        Returns: Json
      }
      set_revised_ship_by: {
        Args: { p_date: string; p_seller_order_id: string; p_today: string }
        Returns: boolean
      }
      settle_seller_holdback: {
        Args: { p_holdback_id: string }
        Returns: number
      }
      ship_seller_order: {
        Args: {
          p_carrier: string
          p_new_hold_days: number
          p_seller_order_id: string
          p_tracking: string
        }
        Returns: boolean
      }
      short_display_name: { Args: { p_name: string }; Returns: string }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      sponsored_placement_delivery: {
        Args: { p_placement_ids: string[] }
        Returns: {
          clicks: number
          impressions: number
          placement_id: string
        }[]
      }
      stockist_product_owned: {
        Args: {
          p_directory_product_id: string
          p_marketplace_product_id: string
        }
        Returns: boolean
      }
      stores_near_zip: {
        Args: { p_limit?: number; p_miles?: number; p_zip: string }
        Returns: Json
      }
      suggest_us_places: {
        Args: {
          p_alt_name?: string
          p_alt_state?: string
          p_limit?: number
          p_name: string
          p_state?: string
        }
        Returns: {
          geoid: string
          label: string
          name: string
          state_code: string
        }[]
      }
      sync_owner_plan_tiers: {
        Args: { p_anchor?: string; p_fill?: boolean; p_owner: string }
        Returns: Json
      }
      unread_message_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      use_download: { Args: { p_grant_id: string }; Returns: number }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
