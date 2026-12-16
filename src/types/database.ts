export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_logs": {
                  Row: {
                    "action": string,"actor_type": string,"actor_user_id": string | null,"created_at": string,"entity_id": string | null,"entity_type": string | null,"id": number,"metadata": NonNullable<Json>,"new_values": Json | null,"old_values": Json | null,"organization_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_type": string,"actor_user_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: never,"metadata"?: NonNullable<Json>,"new_values"?: Json | null,"old_values"?: Json | null,"organization_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_type"?: string,"actor_user_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: never,"metadata"?: NonNullable<Json>,"new_values"?: Json | null,"old_values"?: Json | null,"organization_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"auth_otp_events": {
                  Row: {
                    "created_at": string,"email": string,"id": number,"ip_address": unknown,"kind": string,"purpose": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"id"?: never,"ip_address"?: unknown,"kind": string,"purpose": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"id"?: never,"ip_address"?: unknown,"kind"?: string,"purpose"?: string
                  }
                  Relationships: [
                    
                  ]
                },"branches": {
                  Row: {
                    "address": string | null,"city": string | null,"created_at": string,"google_maps_url": string | null,"google_review_url": string | null,"id": string,"is_active": boolean,"latitude": number | null,"longitude": number | null,"name": string,"organization_id": string,"province": Database["public"]['Enums']["pk_province"] | null,"public_code": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"city"?: string | null,"created_at"?: string,"google_maps_url"?: string | null,"google_review_url"?: string | null,"id"?: string,"is_active"?: boolean,"latitude"?: number | null,"longitude"?: number | null,"name": string,"organization_id": string,"province"?: Database["public"]['Enums']["pk_province"] | null,"public_code"?: string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"city"?: string | null,"created_at"?: string,"google_maps_url"?: string | null,"google_review_url"?: string | null,"id"?: string,"is_active"?: boolean,"latitude"?: number | null,"longitude"?: number | null,"name"?: string,"organization_id"?: string,"province"?: Database["public"]['Enums']["pk_province"] | null,"public_code"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "branches_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"check_ins": {
                  Row: {
                    "branch_id": string,"claimed_at": string | null,"claimed_by": string | null,"code": string,"created_at": string,"customer_id": string,"expires_at": string,"id": string,"organization_id": string,"status": Database["public"]['Enums']["check_in_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"claimed_at"?: string | null,"claimed_by"?: string | null,"code": string,"created_at"?: string,"customer_id": string,"expires_at"?: string,"id"?: string,"organization_id": string,"status"?: Database["public"]['Enums']["check_in_status"]
                  }
                  Update: {
                    "branch_id"?: string,"claimed_at"?: string | null,"claimed_by"?: string | null,"code"?: string,"created_at"?: string,"customer_id"?: string,"expires_at"?: string,"id"?: string,"organization_id"?: string,"status"?: Database["public"]['Enums']["check_in_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "check_ins_organization_id_branch_id_fkey"
      columns: ["organization_id","branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "check_ins_organization_id_customer_id_fkey"
      columns: ["organization_id","customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "check_ins_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"contact_messages": {
                  Row: {
                    "created_at": string,"email": string,"id": string,"ip_address": unknown,"kind": string,"message": string,"name": string,"phone": string | null,"resolved_at": string | null,"resolved_by": string | null,"restaurant": string | null,"status": string,"topic": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"id"?: string,"ip_address"?: unknown,"kind": string,"message": string,"name": string,"phone"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"restaurant"?: string | null,"status"?: string,"topic"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"id"?: string,"ip_address"?: unknown,"kind"?: string,"message"?: string,"name"?: string,"phone"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"restaurant"?: string | null,"status"?: string,"topic"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"customers": {
                  Row: {
                    "birthday": string | null,"counted_visits": number,"created_at": string,"diner_id": string,"display_name": string | null,"first_branch_id": string | null,"id": string,"last_visit_at": string | null,"marketing_opt_in": boolean,"marketing_opt_in_at": string | null,"marketing_opt_out_at": string | null,"organization_id": string,"phone_e164": string,"referral_code": string,"total_spend_minor": number,"total_visits": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "birthday"?: string | null,"counted_visits"?: number,"created_at"?: string,"diner_id": string,"display_name"?: string | null,"first_branch_id"?: string | null,"id"?: string,"last_visit_at"?: string | null,"marketing_opt_in"?: boolean,"marketing_opt_in_at"?: string | null,"marketing_opt_out_at"?: string | null,"organization_id": string,"phone_e164": string,"referral_code": string,"total_spend_minor"?: number,"total_visits"?: number,"updated_at"?: string
                  }
                  Update: {
                    "birthday"?: string | null,"counted_visits"?: number,"created_at"?: string,"diner_id"?: string,"display_name"?: string | null,"first_branch_id"?: string | null,"id"?: string,"last_visit_at"?: string | null,"marketing_opt_in"?: boolean,"marketing_opt_in_at"?: string | null,"marketing_opt_out_at"?: string | null,"organization_id"?: string,"phone_e164"?: string,"referral_code"?: string,"total_spend_minor"?: number,"total_visits"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_diner_id_fkey"
      columns: ["diner_id"]
isOneToOne: false
      referencedRelation: "diners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customers_organization_id_first_branch_id_fkey"
      columns: ["organization_id","first_branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "customers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"diner_devices": {
                  Row: {
                    "created_at": string,"diner_id": string,"expires_at": string,"id": string,"last_seen_at": string,"revoked_at": string | null,"token_hash": string,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"diner_id": string,"expires_at"?: string,"id"?: string,"last_seen_at"?: string,"revoked_at"?: string | null,"token_hash": string,"user_agent"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"diner_id"?: string,"expires_at"?: string,"id"?: string,"last_seen_at"?: string,"revoked_at"?: string | null,"token_hash"?: string,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "diner_devices_diner_id_fkey"
      columns: ["diner_id"]
isOneToOne: false
      referencedRelation: "diners"
      referencedColumns: ["id"]
    }
                  ]
                },"diners": {
                  Row: {
                    "created_at": string,"id": string,"last_verified_at": string,"phone_e164": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"last_verified_at"?: string,"phone_e164": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"last_verified_at"?: string,"phone_e164"?: string
                  }
                  Relationships: [
                    
                  ]
                },"feedback": {
                  Row: {
                    "branch_id": string,"comment": string | null,"created_at": string,"customer_id": string,"id": string,"organization_id": string,"rating": number,"visit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"comment"?: string | null,"created_at"?: string,"customer_id": string,"id"?: string,"organization_id": string,"rating": number,"visit_id"?: string | null
                  }
                  Update: {
                    "branch_id"?: string,"comment"?: string | null,"created_at"?: string,"customer_id"?: string,"id"?: string,"organization_id"?: string,"rating"?: number,"visit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "feedback_organization_id_branch_id_fkey"
      columns: ["organization_id","branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "feedback_organization_id_customer_id_fkey"
      columns: ["organization_id","customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "feedback_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feedback_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: true
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"branch_id": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"organization_id": string,"revoked_at": string | null,"role": Database["public"]['Enums']["org_role"],"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"branch_id"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id": string,"revoked_at"?: string | null,"role": Database["public"]['Enums']["org_role"],"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"branch_id"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id"?: string,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["org_role"],"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_organization_id_branch_id_fkey"
      columns: ["organization_id","branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "invitations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "amount_due_minor": number,"amount_paid_minor": number,"created_at": string,"currency": string,"hosted_invoice_url": string | null,"id": string,"invoice_pdf": string | null,"number": string | null,"organization_id": string,"paid_at": string | null,"period_end": string | null,"period_start": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_due_minor"?: number,"amount_paid_minor"?: number,"created_at"?: string,"currency": string,"hosted_invoice_url"?: string | null,"id": string,"invoice_pdf"?: string | null,"number"?: string | null,"organization_id": string,"paid_at"?: string | null,"period_end"?: string | null,"period_start"?: string | null,"status": string,"updated_at"?: string
                  }
                  Update: {
                    "amount_due_minor"?: number,"amount_paid_minor"?: number,"created_at"?: string,"currency"?: string,"hosted_invoice_url"?: string | null,"id"?: string,"invoice_pdf"?: string | null,"number"?: string | null,"organization_id"?: string,"paid_at"?: string | null,"period_end"?: string | null,"period_start"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"loyalty_programs": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_current": boolean,"min_spend_minor": number,"organization_id": string,"reward_description": string | null,"reward_title": string,"reward_validity_days": number,"version": number,"visits_required": number,"window_days": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_current"?: boolean,"min_spend_minor"?: number,"organization_id": string,"reward_description"?: string | null,"reward_title": string,"reward_validity_days": number,"version": number,"visits_required": number,"window_days": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_current"?: boolean,"min_spend_minor"?: number,"organization_id"?: string,"reward_description"?: string | null,"reward_title"?: string,"reward_validity_days"?: number,"version"?: number,"visits_required"?: number,"window_days"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "loyalty_programs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"menu_categories": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"is_active": boolean,"name": string,"organization_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"organization_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "menu_categories_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"menu_items": {
                  Row: {
                    "category_id": string,"created_at": string,"description": string | null,"id": string,"image_path": string | null,"is_available": boolean,"is_featured": boolean,"name": string,"organization_id": string,"price_minor": number,"sort_order": number,"tags": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"image_path"?: string | null,"is_available"?: boolean,"is_featured"?: boolean,"name": string,"organization_id": string,"price_minor": number,"sort_order"?: number,"tags"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"image_path"?: string | null,"is_available"?: boolean,"is_featured"?: boolean,"name"?: string,"organization_id"?: string,"price_minor"?: number,"sort_order"?: number,"tags"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "menu_items_organization_id_category_id_fkey"
      columns: ["organization_id","category_id"]
isOneToOne: false
      referencedRelation: "menu_categories"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "menu_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"customer_id": string | null,"error": string | null,"id": string,"kind": string,"organization_id": string,"phone_e164": string,"provider_id": string | null,"sent_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"error"?: string | null,"id"?: string,"kind": string,"organization_id": string,"phone_e164": string,"provider_id"?: string | null,"sent_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"error"?: string | null,"id"?: string,"kind"?: string,"organization_id"?: string,"phone_e164"?: string,"provider_id"?: string | null,"sent_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_organization_id_customer_id_fkey"
      columns: ["organization_id","customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "messages_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "id": string,"line_total_minor": number,"menu_item_id": string | null,"name": string,"note": string | null,"order_id": string,"organization_id": string,"quantity": number,"unit_price_minor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"line_total_minor": number,"menu_item_id"?: string | null,"name": string,"note"?: string | null,"order_id": string,"organization_id": string,"quantity": number,"unit_price_minor": number
                  }
                  Update: {
                    "id"?: string,"line_total_minor"?: number,"menu_item_id"?: string | null,"name"?: string,"note"?: string | null,"order_id"?: string,"organization_id"?: string,"quantity"?: number,"unit_price_minor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_menu_item_id_fkey"
      columns: ["menu_item_id"]
isOneToOne: false
      referencedRelation: "menu_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_organization_id_order_id_fkey"
      columns: ["organization_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "branch_id": string,"cancel_reason": string | null,"closed_at": string | null,"closed_by": string | null,"created_at": string,"customer_id": string | null,"diner_id": string | null,"id": string,"invoice_no": string | null,"note": string | null,"number": number,"organization_id": string,"payment_method": Database["public"]['Enums']["payment_method"] | null,"service_minor": number,"status": Database["public"]['Enums']["order_status"],"status_changed_at": string,"subtotal_minor": number,"table_id": string | null,"tax_minor": number,"tax_rate_bps": number,"total_minor": number,"updated_at": string,"visit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"cancel_reason"?: string | null,"closed_at"?: string | null,"closed_by"?: string | null,"created_at"?: string,"customer_id"?: string | null,"diner_id"?: string | null,"id"?: string,"invoice_no"?: string | null,"note"?: string | null,"number": number,"organization_id": string,"payment_method"?: Database["public"]['Enums']["payment_method"] | null,"service_minor"?: number,"status"?: Database["public"]['Enums']["order_status"],"status_changed_at"?: string,"subtotal_minor": number,"table_id"?: string | null,"tax_minor"?: number,"tax_rate_bps"?: number,"total_minor": number,"updated_at"?: string,"visit_id"?: string | null
                  }
                  Update: {
                    "branch_id"?: string,"cancel_reason"?: string | null,"closed_at"?: string | null,"closed_by"?: string | null,"created_at"?: string,"customer_id"?: string | null,"diner_id"?: string | null,"id"?: string,"invoice_no"?: string | null,"note"?: string | null,"number"?: number,"organization_id"?: string,"payment_method"?: Database["public"]['Enums']["payment_method"] | null,"service_minor"?: number,"status"?: Database["public"]['Enums']["order_status"],"status_changed_at"?: string,"subtotal_minor"?: number,"table_id"?: string | null,"tax_minor"?: number,"tax_rate_bps"?: number,"total_minor"?: number,"updated_at"?: string,"visit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_diner_id_fkey"
      columns: ["diner_id"]
isOneToOne: false
      referencedRelation: "diners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_organization_id_branch_id_fkey"
      columns: ["organization_id","branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "orders_organization_id_customer_id_fkey"
      columns: ["organization_id","customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "orders_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_organization_id_table_id_fkey"
      columns: ["organization_id","table_id"]
isOneToOne: false
      referencedRelation: "restaurant_tables"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"organization_members": {
                  Row: {
                    "branch_id": string | null,"created_at": string,"id": string,"invited_by": string | null,"organization_id": string,"role": Database["public"]['Enums']["org_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id"?: string | null,"created_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id": string,"role": Database["public"]['Enums']["org_role"],"user_id": string
                  }
                  Update: {
                    "branch_id"?: string | null,"created_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id"?: string,"role"?: Database["public"]['Enums']["org_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_members_organization_id_branch_id_fkey"
      columns: ["organization_id","branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "organization_members_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "brand_color": string,"city": string | null,"country_code": string,"created_at": string,"created_by": string | null,"currency": string,"id": string,"invoice_prefix": string,"invoice_seq": number,"logo_path": string | null,"name": string,"ntn": string | null,"onboarding_completed_at": string | null,"order_seq": number,"ordering_enabled": boolean,"phone": string | null,"service_charge_bps": number,"setup_status": string,"setup_step": string | null,"slug": string,"status": Database["public"]['Enums']["org_status"],"strn": string | null,"tax_authority": Database["public"]['Enums']["tax_authority"],"tax_rate_card_bps": number,"tax_rate_cash_bps": number,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_color"?: string,"city"?: string | null,"country_code"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"invoice_prefix"?: string,"invoice_seq"?: number,"logo_path"?: string | null,"name": string,"ntn"?: string | null,"onboarding_completed_at"?: string | null,"order_seq"?: number,"ordering_enabled"?: boolean,"phone"?: string | null,"service_charge_bps"?: number,"setup_status"?: string,"setup_step"?: string | null,"slug": string,"status"?: Database["public"]['Enums']["org_status"],"strn"?: string | null,"tax_authority"?: Database["public"]['Enums']["tax_authority"],"tax_rate_card_bps"?: number,"tax_rate_cash_bps"?: number,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "brand_color"?: string,"city"?: string | null,"country_code"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"invoice_prefix"?: string,"invoice_seq"?: number,"logo_path"?: string | null,"name"?: string,"ntn"?: string | null,"onboarding_completed_at"?: string | null,"order_seq"?: number,"ordering_enabled"?: boolean,"phone"?: string | null,"service_charge_bps"?: number,"setup_status"?: string,"setup_step"?: string | null,"slug"?: string,"status"?: Database["public"]['Enums']["org_status"],"strn"?: string | null,"tax_authority"?: Database["public"]['Enums']["tax_authority"],"tax_rate_card_bps"?: number,"tax_rate_cash_bps"?: number,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"otp_challenges": {
                  Row: {
                    "attempts": number,"channel": string,"code_hash": string,"consumed_at": string | null,"created_at": string,"expires_at": string,"id": string,"ip_address": unknown,"phone_e164": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"channel"?: string,"code_hash": string,"consumed_at"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"ip_address"?: unknown,"phone_e164": string
                  }
                  Update: {
                    "attempts"?: number,"channel"?: string,"code_hash"?: string,"consumed_at"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"ip_address"?: unknown,"phone_e164"?: string
                  }
                  Relationships: [
                    
                  ]
                },"plans": {
                  Row: {
                    "currency": string,"features": NonNullable<Json>,"is_public": boolean,"max_branches": number | null,"max_loyalty_members": number | null,"max_staff_seats": number | null,"name": string,"price_minor": number,"sort_order": number,"stripe_price_id": string | null,"tagline": string,"tier": Database["public"]['Enums']["plan_tier"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "currency"?: string,"features"?: NonNullable<Json>,"is_public"?: boolean,"max_branches"?: number | null,"max_loyalty_members"?: number | null,"max_staff_seats"?: number | null,"name": string,"price_minor": number,"sort_order"?: number,"stripe_price_id"?: string | null,"tagline": string,"tier": Database["public"]['Enums']["plan_tier"],"updated_at"?: string
                  }
                  Update: {
                    "currency"?: string,"features"?: NonNullable<Json>,"is_public"?: boolean,"max_branches"?: number | null,"max_loyalty_members"?: number | null,"max_staff_seats"?: number | null,"name"?: string,"price_minor"?: number,"sort_order"?: number,"stripe_price_id"?: string | null,"tagline"?: string,"tier"?: Database["public"]['Enums']["plan_tier"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"note": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"note"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"note"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string | null,"id": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name"?: string | null,"id": string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string | null,"id"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"referrals": {
                  Row: {
                    "created_at": string,"id": string,"organization_id": string,"qualified_at": string | null,"referee_customer_id": string,"referrer_customer_id": string,"reward_id": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"organization_id": string,"qualified_at"?: string | null,"referee_customer_id": string,"referrer_customer_id": string,"reward_id"?: string | null,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"organization_id"?: string,"qualified_at"?: string | null,"referee_customer_id"?: string,"referrer_customer_id"?: string,"reward_id"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "referrals_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "referrals_organization_id_referee_customer_id_fkey"
      columns: ["organization_id","referee_customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "referrals_organization_id_referrer_customer_id_fkey"
      columns: ["organization_id","referrer_customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "referrals_organization_id_reward_id_fkey"
      columns: ["organization_id","reward_id"]
isOneToOne: false
      referencedRelation: "rewards"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"restaurant_tables": {
                  Row: {
                    "branch_id": string,"created_at": string,"id": string,"is_active": boolean,"label": string,"organization_id": string,"public_code": string,"seats": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"label": string,"organization_id": string,"public_code"?: string,"seats"?: number | null
                  }
                  Update: {
                    "branch_id"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"label"?: string,"organization_id"?: string,"public_code"?: string,"seats"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "restaurant_tables_organization_id_branch_id_fkey"
      columns: ["organization_id","branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "restaurant_tables_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"reward_settings": {
                  Row: {
                    "birthday_enabled": boolean,"birthday_title": string,"birthday_validity_days": number,"organization_id": string,"referral_enabled": boolean,"referral_title": string,"referral_validity_days": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "birthday_enabled"?: boolean,"birthday_title"?: string,"birthday_validity_days"?: number,"organization_id": string,"referral_enabled"?: boolean,"referral_title"?: string,"referral_validity_days"?: number,"updated_at"?: string
                  }
                  Update: {
                    "birthday_enabled"?: boolean,"birthday_title"?: string,"birthday_validity_days"?: number,"organization_id"?: string,"referral_enabled"?: boolean,"referral_title"?: string,"referral_validity_days"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reward_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"rewards": {
                  Row: {
                    "created_at": string,"customer_id": string,"expires_at": string,"id": string,"kind": string,"organization_id": string,"program_id": string,"redeemed_at": string | null,"redeemed_branch_id": string | null,"redeemed_by": string | null,"status": Database["public"]['Enums']["reward_status"],"title": string,"unlocked_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id": string,"expires_at": string,"id"?: string,"kind"?: string,"organization_id": string,"program_id": string,"redeemed_at"?: string | null,"redeemed_branch_id"?: string | null,"redeemed_by"?: string | null,"status"?: Database["public"]['Enums']["reward_status"],"title": string,"unlocked_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: string,"expires_at"?: string,"id"?: string,"kind"?: string,"organization_id"?: string,"program_id"?: string,"redeemed_at"?: string | null,"redeemed_branch_id"?: string | null,"redeemed_by"?: string | null,"status"?: Database["public"]['Enums']["reward_status"],"title"?: string,"unlocked_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rewards_organization_id_customer_id_fkey"
      columns: ["organization_id","customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "rewards_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rewards_organization_id_program_id_fkey"
      columns: ["organization_id","program_id"]
isOneToOne: false
      referencedRelation: "loyalty_programs"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "rewards_organization_id_redeemed_branch_id_fkey"
      columns: ["organization_id","redeemed_branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"stripe_events": {
                  Row: {
                    "error": string | null,"id": string,"processed_at": string | null,"received_at": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "error"?: string | null,"id": string,"processed_at"?: string | null,"received_at"?: string,"type": string
                  }
                  Update: {
                    "error"?: string | null,"id"?: string,"processed_at"?: string | null,"received_at"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"subscriptions": {
                  Row: {
                    "branch_quantity": number,"cancel_at_period_end": boolean,"created_at": string,"current_period_end": string | null,"organization_id": string,"plan": Database["public"]['Enums']["plan_tier"],"status": Database["public"]['Enums']["subscription_status"],"stripe_customer_id": string | null,"stripe_subscription_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_quantity"?: number,"cancel_at_period_end"?: boolean,"created_at"?: string,"current_period_end"?: string | null,"organization_id": string,"plan"?: Database["public"]['Enums']["plan_tier"],"status"?: Database["public"]['Enums']["subscription_status"],"stripe_customer_id"?: string | null,"stripe_subscription_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "branch_quantity"?: number,"cancel_at_period_end"?: boolean,"created_at"?: string,"current_period_end"?: string | null,"organization_id"?: string,"plan"?: Database["public"]['Enums']["plan_tier"],"status"?: Database["public"]['Enums']["subscription_status"],"stripe_customer_id"?: string | null,"stripe_subscription_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_plan_fkey"
      columns: ["plan"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["tier"]
    }
                  ]
                },"visits": {
                  Row: {
                    "bill_amount_minor": number,"branch_id": string,"business_date": string,"check_in_id": string | null,"created_at": string,"customer_id": string,"id": string,"organization_id": string,"program_id": string,"recorded_by": string | null,"result": Database["public"]['Enums']["visit_result"],"reward_id": string | null,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bill_amount_minor": number,"branch_id": string,"business_date": string,"check_in_id"?: string | null,"created_at"?: string,"customer_id": string,"id"?: string,"organization_id": string,"program_id": string,"recorded_by"?: string | null,"result": Database["public"]['Enums']["visit_result"],"reward_id"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "bill_amount_minor"?: number,"branch_id"?: string,"business_date"?: string,"check_in_id"?: string | null,"created_at"?: string,"customer_id"?: string,"id"?: string,"organization_id"?: string,"program_id"?: string,"recorded_by"?: string | null,"result"?: Database["public"]['Enums']["visit_result"],"reward_id"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "visits_check_in_id_fkey"
      columns: ["check_in_id"]
isOneToOne: false
      referencedRelation: "check_ins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visits_organization_id_branch_id_fkey"
      columns: ["organization_id","branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "visits_organization_id_customer_id_fkey"
      columns: ["organization_id","customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "visits_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visits_organization_id_program_id_fkey"
      columns: ["organization_id","program_id"]
isOneToOne: false
      referencedRelation: "loyalty_programs"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "visits_organization_id_reward_id_fkey"
      columns: ["organization_id","reward_id"]
isOneToOne: false
      referencedRelation: "rewards"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token_hash": string }; Returns: string
                           },
"admin_daily_stats":
{ Args: { "p_days"?: number }; Returns: {
              "day": string,"new_guests": number,"new_restaurants": number,"rewards": number,"visits": number
            }[]
                           },
"admin_platform_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_restaurants":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_plan"?: Database["public"]['Enums']["plan_tier"],"p_search"?: string }; Returns: {
              "branches": number,"city": string,"created_at": string,"current_period_end": string,"id": string,"last_visit_at": string,"members": number,"name": string,"onboarding_completed": boolean,"owner_email": string,"owner_name": string,"owner_phone": string,"phone": string,"plan": Database["public"]['Enums']["plan_tier"],"revenue_minor": number,"rewards_30d": number,"slug": string,"status": Database["public"]['Enums']["org_status"],"subscription_status": Database["public"]['Enums']["subscription_status"],"team": number,"total_count": number,"visits_30d": number
            }[]
                           },
"admin_revenue_monthly":
{ Args: { "p_months"?: number }; Returns: {
              "invoices": number,"month": string,"paying_restaurants": number,"revenue_minor": number
            }[]
                           },
"admin_users":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_search"?: string }; Returns: {
              "banned_until": string,"created_at": string,"email": string,"full_name": string,"id": string,"is_platform_admin": boolean,"last_sign_in_at": string,"phone": string,"restaurants": Json,"total_count": number
            }[]
                           },
"almost_there":
{ Args: { "p_limit"?: number,"p_org": string }; Returns: {
              "customer_id": string,"display_name": string,"last_visit_at": string,"marketing_opt_in": boolean,"phone_e164": string,"stamps": number,"total_count": number,"visits_required": number
            }[]
                           },
"claim_check_in":
{ Args: { "p_bill_minor": number,"p_branch": string,"p_code": string }; Returns: Json
                           },
"create_branch":
{ Args: { "p_address": string,"p_city": string,"p_google_maps_url": string,"p_name": string,"p_org": string,"p_province": Database["public"]['Enums']["pk_province"] }; Returns: string
                           },
"guest_card":
{ Args: { "p_branch_code": string,"p_diner"?: string }; Returns: Json
                           },
"guest_check_in":
{ Args: { "p_branch_code": string,"p_diner": string,"p_fresh"?: boolean,"p_ref"?: string }; Returns: Json
                           },
"guest_leave_feedback":
{ Args: { "p_branch_code": string,"p_comment": string,"p_diner": string,"p_rating": number,"p_visit": string }; Returns: undefined
                           },
"guest_menu":
{ Args: { "p_branch_code": string }; Returns: Json
                           },
"guest_orders":
{ Args: { "p_branch_code": string,"p_diner": string,"p_table_code"?: string }; Returns: Json
                           },
"guest_place_order":
{ Args: { "p_branch_code": string,"p_diner": string,"p_items": Json,"p_note"?: string,"p_table_code": string }; Returns: Json
                           },
"guest_set_birthday":
{ Args: { "p_branch_code": string,"p_day": number,"p_diner": string,"p_month": number }; Returns: Json
                           },
"guest_table":
{ Args: { "p_branch_code": string,"p_table_code": string }; Returns: Json
                           },
"guest_visits":
{ Args: { "p_branch_code": string,"p_diner": string }; Returns: Json
                           },
"invite_member":
{ Args: { "p_branch": string,"p_email": string,"p_org": string,"p_role": Database["public"]['Enums']["org_role"],"p_token_hash": string }; Returns: string
                           },
"issue_birthday_rewards":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"my_restaurants":
{ Args: Record<PropertyKey, never>; Returns: {
              "branch_id": string,"name": string,"onboarding_completed": boolean,"organization_id": string,"plan": Database["public"]['Enums']["plan_tier"],"role": Database["public"]['Enums']["org_role"],"slug": string,"status": Database["public"]['Enums']["org_status"]
            }[]
                           },
"record_customer_export":
{ Args: { "p_org": string,"p_rows": number }; Returns: undefined
                           },
"redeem_reward":
{ Args: { "p_branch": string,"p_reward": string }; Returns: Json
                           },
"register_restaurant":
{ Args: { "p_city": string,"p_name": string,"p_phone"?: string,"p_province"?: Database["public"]['Enums']["pk_province"] }; Returns: string
                           },
"remove_member":
{ Args: { "p_org": string,"p_user": string }; Returns: undefined
                           },
"restaurant_daily_stats":
{ Args: { "p_days"?: number,"p_org": string }; Returns: {
              "day": string,"new_members": number,"returning_guests": number,"rewards_redeemed": number,"rewards_unlocked": number,"spend_minor": number,"stamped": number,"visits": number
            }[]
                           },
"revoke_invitation":
{ Args: { "p_invitation": string }; Returns: undefined
                           },
"save_loyalty_program":
{ Args: { "p_min_spend_minor": number,"p_org": string,"p_reward_description": string,"p_reward_title": string,"p_reward_validity_days": number,"p_visits_required": number,"p_window_days": number }; Returns: string
                           },
"staff_check_in_preview":
{ Args: { "p_branch": string,"p_code": string }; Returns: Json
                           },
"staff_close_order":
{ Args: { "p_method": Database["public"]['Enums']["payment_method"],"p_order": string,"p_stamp"?: boolean }; Returns: Json
                           },
"staff_customer_card":
{ Args: { "p_customer": string }; Returns: Json
                           },
"staff_set_order_status":
{ Args: { "p_order": string,"p_reason"?: string,"p_status": Database["public"]['Enums']["order_status"] }; Returns: undefined
                           },
"update_branch":
{ Args: { "p_address": string,"p_branch": string,"p_city": string,"p_google_maps_url": string,"p_is_active": boolean,"p_name": string,"p_province": Database["public"]['Enums']["pk_province"] }; Returns: undefined
                           },
"void_visit":
{ Args: { "p_reason": string,"p_visit": string }; Returns: undefined
                           }
          }
          Enums: {
            "check_in_status": "pending"|"claimed"|"expired"|"cancelled","order_status": "placed"|"accepted"|"ready"|"served"|"closed"|"cancelled","org_role": "owner"|"manager"|"staff","org_status": "active"|"suspended"|"closed","payment_method": "cash"|"card"|"raast"|"easypaisa"|"jazzcash","pk_province": "punjab"|"sindh"|"khyber_pakhtunkhwa"|"balochistan"|"islamabad"|"gilgit_baltistan"|"azad_kashmir","plan_tier": "starter"|"growth"|"pro","reward_status": "available"|"redeemed"|"expired"|"void","subscription_status": "trialing"|"active"|"past_due"|"canceled"|"incomplete"|"unpaid","tax_authority": "none"|"fbr"|"pra"|"srb"|"kpra"|"bra"|"ict","visit_result": "counted"|"below_minimum_spend"|"daily_limit_reached"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "check_in_status": ["pending", "claimed", "expired", "cancelled"],"order_status": ["placed", "accepted", "ready", "served", "closed", "cancelled"],"org_role": ["owner", "manager", "staff"],"org_status": ["active", "suspended", "closed"],"payment_method": ["cash", "card", "raast", "easypaisa", "jazzcash"],"pk_province": ["punjab", "sindh", "khyber_pakhtunkhwa", "balochistan", "islamabad", "gilgit_baltistan", "azad_kashmir"],"plan_tier": ["starter", "growth", "pro"],"reward_status": ["available", "redeemed", "expired", "void"],"subscription_status": ["trialing", "active", "past_due", "canceled", "incomplete", "unpaid"],"tax_authority": ["none", "fbr", "pra", "srb", "kpra", "bra", "ict"],"visit_result": ["counted", "below_minimum_spend", "daily_limit_reached"]
          }
        }
} as const
