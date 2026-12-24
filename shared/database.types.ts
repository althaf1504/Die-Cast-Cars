
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "addresses": {
                  Row: {
                    "address_line1": string,"address_line2": string,"city": string,"created_at": string,"id": number,"is_default": boolean,"label": string,"name": string,"phone": string,"postal_code": string,"state": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line1": string,"address_line2"?: string,"city": string,"created_at"?: string,"id"?: never,"is_default"?: boolean,"label"?: string,"name": string,"phone": string,"postal_code": string,"state": string,"user_id"?: string
                  }
                  Update: {
                    "address_line1"?: string,"address_line2"?: string,"city"?: string,"created_at"?: string,"id"?: never,"is_default"?: boolean,"label"?: string,"name"?: string,"phone"?: string,"postal_code"?: string,"state"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"categories": {
                  Row: {
                    "id": number,"name": string,"position": number,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"name": string,"position"?: number,"slug": string
                  }
                  Update: {
                    "id"?: never,"name"?: string,"position"?: number,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"coupons": {
                  Row: {
                    "active": boolean,"code": string,"created_at": string,"ends_at": string | null,"id": number,"kind": string,"max_discount": number | null,"min_subtotal": number,"per_customer_limit": number | null,"starts_at": string | null,"usage_limit": number | null,"used_count": number,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"code": string,"created_at"?: string,"ends_at"?: string | null,"id"?: never,"kind": string,"max_discount"?: number | null,"min_subtotal"?: number,"per_customer_limit"?: number | null,"starts_at"?: string | null,"usage_limit"?: number | null,"used_count"?: number,"value"?: number
                  }
                  Update: {
                    "active"?: boolean,"code"?: string,"created_at"?: string,"ends_at"?: string | null,"id"?: never,"kind"?: string,"max_discount"?: number | null,"min_subtotal"?: number,"per_customer_limit"?: number | null,"starts_at"?: string | null,"usage_limit"?: number | null,"used_count"?: number,"value"?: number
                  }
                  Relationships: [
                    
                  ]
                },"delivery_methods": {
                  Row: {
                    "active": boolean,"by_pin": boolean,"description": string,"free_above": number | null,"id": number,"max_days": number,"min_days": number,"name": string,"position": number,"price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"by_pin"?: boolean,"description"?: string,"free_above"?: number | null,"id"?: never,"max_days": number,"min_days": number,"name": string,"position"?: number,"price": number
                  }
                  Update: {
                    "active"?: boolean,"by_pin"?: boolean,"description"?: string,"free_above"?: number | null,"id"?: never,"max_days"?: number,"min_days"?: number,"name"?: string,"position"?: number,"price"?: number
                  }
                  Relationships: [
                    
                  ]
                },"delivery_zones": {
                  Row: {
                    "id": number,"max_days": number,"min_days": number,"name": string,"position": number,"prefixes": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"max_days": number,"min_days": number,"name": string,"position"?: number,"prefixes"?: (string)[]
                  }
                  Update: {
                    "id"?: never,"max_days"?: number,"min_days"?: number,"name"?: string,"position"?: number,"prefixes"?: (string)[]
                  }
                  Relationships: [
                    
                  ]
                },"order_emails": {
                  Row: {
                    "attempts": number,"created_at": string,"error": string,"kind": string,"order_id": number,"sent_at": string | null,"tried_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"error"?: string,"kind": string,"order_id": number,"sent_at"?: string | null,"tried_at"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"error"?: string,"kind"?: string,"order_id"?: number,"sent_at"?: string | null,"tried_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_emails_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_events": {
                  Row: {
                    "created_at": string,"id": number,"note": string,"order_id": number,"status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"note"?: string,"order_id": number,"status"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"note"?: string,"order_id"?: number,"status"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "id": number,"image_url": string | null,"name": string,"order_id": number,"product_id": number,"quantity": number,"sku": string,"sourced_at": string | null,"to_source": number,"unit_price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"image_url"?: string | null,"name": string,"order_id": number,"product_id": number,"quantity": number,"sku": string,"sourced_at"?: string | null,"to_source"?: number,"unit_price": number
                  }
                  Update: {
                    "id"?: never,"image_url"?: string | null,"name"?: string,"order_id"?: number,"product_id"?: number,"quantity"?: number,"sku"?: string,"sourced_at"?: string | null,"to_source"?: number,"unit_price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "waiting_counts"
      referencedColumns: ["product_id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "access_token": string,"address_line1": string,"address_line2": string,"admin_note": string,"city": string,"country": string,"coupon_code": string | null,"coupon_id": number | null,"courier": string,"created_at": string,"customer_name": string,"delivered_at": string | null,"delivery_fee": number,"delivery_max_days": number,"delivery_min_days": number,"delivery_name": string,"discount": number,"email": string,"gift": boolean,"gift_fee": number,"gift_note": string,"id": number,"idempotency_key": string,"number": string,"payment_status": string,"phone": string,"postal_code": string,"set_discount": number,"state": string,"status": string,"subtotal": number,"total": number | null,"tracking_number": string,"tracking_url": string,"updated_at": string,"user_id": string | null,"whatsapp_ok": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "access_token"?: string,"address_line1": string,"address_line2"?: string,"admin_note"?: string,"city": string,"country"?: string,"coupon_code"?: string | null,"coupon_id"?: number | null,"courier"?: string,"created_at"?: string,"customer_name": string,"delivered_at"?: string | null,"delivery_fee": number,"delivery_max_days": number,"delivery_min_days": number,"delivery_name": string,"discount"?: number,"email": string,"gift"?: boolean,"gift_fee"?: number,"gift_note"?: string,"id"?: never,"idempotency_key": string,"number": string,"payment_status"?: string,"phone": string,"postal_code": string,"set_discount"?: number,"state": string,"status": string,"subtotal": number,"total"?: never,"tracking_number"?: string,"tracking_url"?: string,"updated_at"?: string,"user_id"?: string | null,"whatsapp_ok"?: boolean
                  }
                  Update: {
                    "access_token"?: string,"address_line1"?: string,"address_line2"?: string,"admin_note"?: string,"city"?: string,"country"?: string,"coupon_code"?: string | null,"coupon_id"?: number | null,"courier"?: string,"created_at"?: string,"customer_name"?: string,"delivered_at"?: string | null,"delivery_fee"?: number,"delivery_max_days"?: number,"delivery_min_days"?: number,"delivery_name"?: string,"discount"?: number,"email"?: string,"gift"?: boolean,"gift_fee"?: number,"gift_note"?: string,"id"?: never,"idempotency_key"?: string,"number"?: string,"payment_status"?: string,"phone"?: string,"postal_code"?: string,"set_discount"?: number,"state"?: string,"status"?: string,"subtotal"?: number,"total"?: never,"tracking_number"?: string,"tracking_url"?: string,"updated_at"?: string,"user_id"?: string | null,"whatsapp_ok"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"created_at": string,"id": number,"order_id": number,"paid_at": string | null,"provider": string,"provider_order_id": string,"provider_payment_id": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: never,"order_id": number,"paid_at"?: string | null,"provider": string,"provider_order_id": string,"provider_payment_id"?: string | null,"status"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: never,"order_id"?: number,"paid_at"?: string | null,"provider"?: string,"provider_order_id"?: string,"provider_payment_id"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"policies": {
                  Row: {
                    "body": string,"position": number,"published": boolean,"slug": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"position"?: number,"published"?: boolean,"slug": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"position"?: number,"published"?: boolean,"slug"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"product_images": {
                  Row: {
                    "alt": string,"id": number,"kind": string,"plain": boolean,"position": number,"product_id": number,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alt"?: string,"id"?: never,"kind"?: string,"plain"?: boolean,"position"?: number,"product_id": number,"url": string
                  }
                  Update: {
                    "alt"?: string,"id"?: never,"kind"?: string,"plain"?: boolean,"position"?: number,"product_id"?: number,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "waiting_counts"
      referencedColumns: ["product_id"]
    }
                  ]
                },"product_sourcing": {
                  Row: {
                    "cost": number | null,"notes": string,"product_id": number,"supplier_name": string,"supplier_url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost"?: number | null,"notes"?: string,"product_id": number,"supplier_name"?: string,"supplier_url"?: string
                  }
                  Update: {
                    "cost"?: number | null,"notes"?: string,"product_id"?: number,"supplier_name"?: string,"supplier_url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_sourcing_product_id_fkey"
      columns: ["product_id"]
isOneToOne: true
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_sourcing_product_id_fkey"
      columns: ["product_id"]
isOneToOne: true
      referencedRelation: "waiting_counts"
      referencedColumns: ["product_id"]
    }
                  ]
                },"products": {
                  Row: {
                    "accent": string,"brand": string,"category_id": number | null,"created_at": string,"description": string,"discount_percent": number,"featured": boolean,"id": number,"launch_at": string | null,"length_mm": number | null,"name": string,"price": number,"sale_ends_at": string | null,"sale_starts_at": string | null,"scale": string,"search": string | null,"sell_without_stock": boolean,"series": string,"sku": string,"slug": string,"status": string,"stock": number,"updated_at": string,"current_price": number | null
                  }
                  ComputedFields: "current_price"
                  Insert: {
                    "accent"?: string,"brand"?: string,"category_id"?: number | null,"created_at"?: string,"description"?: string,"discount_percent"?: number,"featured"?: boolean,"id"?: never,"launch_at"?: string | null,"length_mm"?: number | null,"name": string,"price": number,"sale_ends_at"?: string | null,"sale_starts_at"?: string | null,"scale"?: string,"search"?: never,"sell_without_stock"?: boolean,"series"?: string,"sku": string,"slug": string,"status"?: string,"stock"?: number,"updated_at"?: string
                  }
                  Update: {
                    "accent"?: string,"brand"?: string,"category_id"?: number | null,"created_at"?: string,"description"?: string,"discount_percent"?: number,"featured"?: boolean,"id"?: never,"launch_at"?: string | null,"length_mm"?: number | null,"name"?: string,"price"?: number,"sale_ends_at"?: string | null,"sale_starts_at"?: string | null,"scale"?: string,"search"?: never,"sell_without_stock"?: boolean,"series"?: string,"sku"?: string,"slug"?: string,"status"?: string,"stock"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "name": string,"phone": string,"updated_at": string,"user_id": string,"whatsapp_ok": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "name"?: string,"phone"?: string,"updated_at"?: string,"user_id": string,"whatsapp_ok"?: boolean
                  }
                  Update: {
                    "name"?: string,"phone"?: string,"updated_at"?: string,"user_id"?: string,"whatsapp_ok"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"reviews": {
                  Row: {
                    "body": string,"created_at": string,"display_name": string,"id": number,"order_item_id": number,"product_id": number,"rating": number,"reply": string,"status": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"display_name": string,"id"?: never,"order_item_id": number,"product_id": number,"rating": number,"reply"?: string,"status"?: string,"title"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"display_name"?: string,"id"?: never,"order_item_id"?: number,"product_id"?: number,"rating"?: number,"reply"?: string,"status"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: true
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "waiting_counts"
      referencedColumns: ["product_id"]
    }
                  ]
                },"stock_alerts": {
                  Row: {
                    "created_at": string,"id": number,"phone": string,"product_id": number,"told_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"phone": string,"product_id": number,"told_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"phone"?: string,"product_id"?: number,"told_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_alerts_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_alerts_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "waiting_counts"
      referencedColumns: ["product_id"]
    }
                  ]
                },"store_settings": {
                  Row: {
                    "announcement": string,"business_address": string,"gift_on": boolean,"gift_price": number,"id": boolean,"set_discount": number,"store_name": string,"supplier_days": number,"support_email": string,"support_phone": string,"truck": string,"truck_coupon_id": number | null,"truck_until": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement"?: string,"business_address"?: string,"gift_on"?: boolean,"gift_price"?: number,"id"?: boolean,"set_discount"?: number,"store_name"?: string,"supplier_days"?: number,"support_email"?: string,"support_phone"?: string,"truck"?: string,"truck_coupon_id"?: number | null,"truck_until"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "announcement"?: string,"business_address"?: string,"gift_on"?: boolean,"gift_price"?: number,"id"?: boolean,"set_discount"?: number,"store_name"?: string,"supplier_days"?: number,"support_email"?: string,"support_phone"?: string,"truck"?: string,"truck_coupon_id"?: number | null,"truck_until"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_settings_truck_coupon_id_fkey"
      columns: ["truck_coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "items_needed": {
                  Row: {
                    "cost": number | null,"item_ids": (number)[],"name": string,"orders": number,"product_id": number,"sku": string,"stock": number,"supplier_name": string | null,"supplier_url": string | null,"units_to_buy": number,"units_to_ship": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "waiting_counts"
      referencedColumns: ["product_id"]
    }
                  ]
                },"product_ratings": {
                  Row: {
                    "average": number | null,"count": number,"product_id": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "reviews_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "waiting_counts"
      referencedColumns: ["product_id"]
    }
                  ]
                },"product_sales": {
                  Row: {
                    "name": string,"product_id": number,"revenue": number | null,"sku": string,"units": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "waiting_counts"
      referencedColumns: ["product_id"]
    }
                  ]
                },"waiting_counts": {
                  Row: {
                    "name": string,"people": number,"product_id": number,"ready": boolean | null,"slug": string,"stock": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "admin_add_event":
{ Args: { "p_id": number,"p_note": string }; Returns: undefined
                           },
"admin_mark_refunded":
{ Args: { "p_id": number }; Returns: undefined
                           },
"admin_mark_sourced":
{ Args: { "p_item_ids": (number)[] }; Returns: undefined
                           },
"admin_update_order":
{ Args: { "p_courier"?: string,"p_id": number,"p_note"?: string,"p_restock"?: boolean,"p_status": string,"p_tracking_number"?: string,"p_tracking_url"?: string }; Returns: undefined
                           },
"ask_for_alert":
{ Args: { "p_phone": string,"p_product_id": number }; Returns: undefined
                           },
"claim_emails":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"claim_order":
{ Args: { "p_token": string }; Returns: undefined
                           },
"confirm_payment":
{ Args: { "p_amount": number,"p_payment_id": string,"p_provider": string,"p_provider_order_id": string }; Returns: string
                           },
"current_price":
{ Args: { "p": Omit<Database["public"]['Tables']["products"]['Row'], Database["public"]['Tables']["products"]['ComputedFields']> }; Returns: number
                           },
"delivery_estimate":
{ Args: { "p_pin": string,"p_product_id": number }; Returns: Json
                           },
"delivery_zone":
{ Args: { "p_pin": string }; Returns: number
                           },
"find_order":
{ Args: { "p_email": string,"p_number": string }; Returns: string
                           },
"finish_email":
{ Args: { "p_error": string,"p_kind": string,"p_order_id": number }; Returns: undefined
                           },
"get_order":
{ Args: { "p_token": string }; Returns: Json
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_garage":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_orders":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"place_order":
{ Args: { "p": Json }; Returns: Json
                           },
"quote_order":
{ Args: { "p": Json }; Returns: Json
                           },
"sales_since":
{ Args: { "p_since": string }; Returns: {
              "orders": number,"revenue": number
            }[]
                           },
"set_default_address":
{ Args: { "p_id": number }; Returns: undefined
                           },
"start_payment":
{ Args: { "p_amount": number,"p_provider": string,"p_provider_order_id": string,"p_token": string }; Returns: undefined
                           },
"submit_review":
{ Args: { "p_body": string,"p_item_id": number,"p_name": string,"p_rating": number,"p_title": string,"p_token": string }; Returns: undefined
                           },
"truck_offer":
{ Args: Record<PropertyKey, never>; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
