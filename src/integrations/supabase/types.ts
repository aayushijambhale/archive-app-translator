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
      trade_executions: {
        Row: {
          created_at: string
          executed_at: string
          exit_reason: string | null
          fees: number
          id: string
          kind: string
          notes: string | null
          price: number
          quantity: number
          trade_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          executed_at?: string
          exit_reason?: string | null
          fees?: number
          id?: string
          kind: string
          notes?: string | null
          price: number
          quantity: number
          trade_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          executed_at?: string
          exit_reason?: string | null
          fees?: number
          id?: string
          kind?: string
          notes?: string | null
          price?: number
          quantity?: number
          trade_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_executions_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id"]
          },
        ]
      }
      trades: {
        Row: {
          broker_name: string | null
          capital_allocated: number | null
          contract_multiplier: number
          created_at: string
          entry_at: string
          exchange: string
          exit_at: string | null
          id: string
          instrument_name: string | null
          leverage: number | null
          lot_size: number
          notes: string | null
          product: string
          segment: string
          side: string
          status: string
          stop_loss: number | null
          strategy: string | null
          symbol: string
          target_price: number | null
          trade_code: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          broker_name?: string | null
          capital_allocated?: number | null
          contract_multiplier?: number
          created_at?: string
          entry_at?: string
          exchange?: string
          exit_at?: string | null
          id?: string
          instrument_name?: string | null
          leverage?: number | null
          lot_size?: number
          notes?: string | null
          product?: string
          segment: string
          side: string
          status?: string
          stop_loss?: number | null
          strategy?: string | null
          symbol: string
          target_price?: number | null
          trade_code: string
          updated_at?: string
          user_id: string
        }
        Update: {
          broker_name?: string | null
          capital_allocated?: number | null
          contract_multiplier?: number
          created_at?: string
          entry_at?: string
          exchange?: string
          exit_at?: string | null
          id?: string
          instrument_name?: string | null
          leverage?: number | null
          lot_size?: number
          notes?: string | null
          product?: string
          segment?: string
          side?: string
          status?: string
          stop_loss?: number | null
          strategy?: string | null
          symbol?: string
          target_price?: number | null
          trade_code?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      trading_audit_logs: {
        Row: {
          action: string
          after_data: Json | null
          before_data: Json | null
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          user_id: string
        }
        Update: {
          action?: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      trading_journals: {
        Row: {
          created_at: string
          emotional_state: string | null
          entry_mistakes: string | null
          entry_reasoning: string | null
          exit_mistakes: string | null
          id: string
          lessons: string | null
          market_conditions: string | null
          setup_quality: number | null
          strategy_note: string | null
          tags: string | null
          timeframe: string | null
          trade_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emotional_state?: string | null
          entry_mistakes?: string | null
          entry_reasoning?: string | null
          exit_mistakes?: string | null
          id?: string
          lessons?: string | null
          market_conditions?: string | null
          setup_quality?: number | null
          strategy_note?: string | null
          tags?: string | null
          timeframe?: string | null
          trade_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          emotional_state?: string | null
          entry_mistakes?: string | null
          entry_reasoning?: string | null
          exit_mistakes?: string | null
          id?: string
          lessons?: string | null
          market_conditions?: string | null
          setup_quality?: number | null
          strategy_note?: string | null
          tags?: string | null
          timeframe?: string | null
          trade_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trading_journals_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id"]
          },
        ]
      }
      trading_risk_settings: {
        Row: {
          created_at: string
          id: string
          max_daily_loss: number | null
          max_portfolio_risk_percent: number | null
          max_risk_percent: number
          max_trade_risk: number | null
          starting_capital: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          max_daily_loss?: number | null
          max_portfolio_risk_percent?: number | null
          max_risk_percent?: number
          max_trade_risk?: number | null
          starting_capital?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          max_daily_loss?: number | null
          max_portfolio_risk_percent?: number | null
          max_risk_percent?: number
          max_trade_risk?: number | null
          starting_capital?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_trade_with_entry: {
        Args: {
          p_fees?: number
          p_price: number
          p_quantity: number
          p_trade: Json
        }
        Returns: string
      }
      record_trade_exit: {
        Args: {
          p_executed_at?: string
          p_exit_reason?: string
          p_fees?: number
          p_price: number
          p_quantity: number
          p_trade_id: string
        }
        Returns: string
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
