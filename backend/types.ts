/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

export type BowlType = "log_streamer" | "script_webhook" | "iframe_embed";

export interface UserRecord {
  id: number;
  username: string;
  password_hash: string;
  role: "admin" | "operator";
  created_at: string;
}

export interface LogStreamerConfig {
  logPath: string;
  rconHost?: string;
  rconPort?: number;
  rconPassword?: string;
  stdinTargetPm2?: string;
  defaultFilter?: string;
}

export interface ScriptActionItem {
  id: string;
  label: string;
  kind: "script" | "webhook";
  commandOrUrl: string;
  method?: "GET" | "POST";
  color?: string;
}

export interface ScriptWebhookConfig {
  actions: ScriptActionItem[];
}

export interface IframeEmbedConfig {
  url: string;
  allowFullscreen?: boolean;
  sandbox?: string;
}

export type BowlConfig =
  | LogStreamerConfig
  | ScriptWebhookConfig
  | IframeEmbedConfig;

export interface BowlRecord {
  id: number;
  slug: string;
  name: string;
  description: string;
  type: BowlType;
  icon: string;
  config_json: string;
  enabled: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface BowlDto {
  id: number;
  slug: string;
  name: string;
  description: string;
  type: BowlType;
  icon: string;
  config: BowlConfig;
  enabled: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: number;
  user_id: number | null;
  username: string;
  action: string;
  target: string;
  details: string;
  ip_address: string;
  created_at: string;
}

export interface JwtPayload {
  sub: number;
  username: string;
  role: "admin" | "operator";
  exp: number;
}
