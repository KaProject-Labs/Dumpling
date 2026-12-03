<script setup lang="ts">
/*
 * DumplingPanel - Open-Source VPS Management Panel
 * Copyright (C) 2026 DumplingPanel Contributors
 * License: GNU GPL-3.0-or-later
 */
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { IconDatabase, IconDownload, IconPlayerPlay, IconTable } from "@tabler/icons-vue";
import { apiFetch } from "../api/client";
import { useToastStore } from "../stores/toast";

interface DbService {
  name: string;
  active: boolean;
}

interface SqliteTable {
  name: string;
  sql: string;
}

const { t } = useI18n();
const toast = useToastStore();

const services = ref<DbService[]>([]);
const dbPath = ref("");
const tables = ref<SqliteTable[]>([]);
const sqlQuery = ref("SELECT name, type FROM sqlite_master WHERE type='table';");
const rows = ref<Array<Record<string, unknown>>>([]);
const queryInfo = ref("");

const columns = computed(() => {
  if (rows.value.length === 0) return [];
  return Object.keys(rows.value[0]!);
});

async function loadServices() {
  try {
    const res = await apiFetch<{ defaultDbPath: string; services: DbService[] }>(
      "/api/databases/services"
    );
    services.value = res.services;
    if (!dbPath.value) dbPath.value = res.defaultDbPath;
    await loadTables();
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function loadTables() {
  try {
    const res = await apiFetch<{ dbPath: string; tables: SqliteTable[] }>(
      `/api/databases/sqlite/tables?path=${encodeURIComponent(dbPath.value)}`
    );
    dbPath.value = res.dbPath;
    tables.value = res.tables;
  } catch (err) {
    toast.push(err instanceof Error ? err.message : t("common.error"), "danger");
  }
}

async function runQuery() {
  try {
    const res = await apiFetch<{
      rows: Array<Record<string, unknown>>;
      count?: number;
      changes?: number;
    }>("/api/databases/sqlite/query", {
      method: "POST",
      body: JSON.stringify({ path: dbPath.value, sql: sqlQuery.value }),
    });
    rows.value = res.rows ?? [];
    queryInfo.value =
      res.count !== undefined
        ? `${res.count} row(s) returned`
        : `${res.changes ?? 0} row(s) affected`;
  } catch (err) {
    toast.push(err instanceof Error ? err.message : "SQL error", "danger");
  }
}

function inspectTable(name: string) {
  sqlQuery.value = `SELECT * FROM "${name}" LIMIT 50;`;
  void runQuery();
}

function exportJson() {
  const blob = new Blob([JSON.stringify(rows.value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `query-result-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

onMounted(loadServices);
</script>

<template>
  <div>
    <div class="page-header d-print-none mb-3">
      <h2 class="page-title d-flex align-items-center gap-2">
        <IconDatabase :size="22" />
        {{ t("databases.title") }}
      </h2>
    </div>

    <!-- System DB Services -->
    <div v-if="services.length > 0" class="row row-cards mb-3">
      <div v-for="svc in services" :key="svc.name" class="col-sm-6 col-md-4 col-lg">
        <div class="card">
          <div class="card-body py-2 px-3 d-flex justify-content-between align-items-center">
            <span class="fw-bold small">{{ svc.name }}</span>
            <span class="badge" :class="svc.active ? 'bg-success-lt' : 'bg-secondary-lt'">
              {{ svc.active ? "active" : "inactive" }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <div class="row row-cards">
      <!-- Tables Sidebar -->
      <div class="col-lg-3">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">SQLite Tables</h3>
          </div>
          <div class="card-body border-bottom">
            <label class="form-label small">{{ t("databases.sqlitePath") }}</label>
            <div class="input-group input-group-sm">
              <input v-model="dbPath" type="text" class="form-control font-monospace" />
              <button type="button" class="btn btn-primary" @click="loadTables">Load</button>
            </div>
          </div>
          <div class="list-group list-group-flush">
            <button
              v-for="tbl in tables"
              :key="tbl.name"
              type="button"
              class="list-group-item list-group-item-action d-flex align-items-center gap-2"
              @click="inspectTable(tbl.name)"
            >
              <IconTable :size="15" class="text-primary" />
              <span class="font-monospace small">{{ tbl.name }}</span>
            </button>
            <div v-if="tables.length === 0" class="p-3 text-secondary small">No tables found.</div>
          </div>
        </div>
      </div>

      <!-- Query Editor & Results -->
      <div class="col-lg-9">
        <div class="card mb-3">
          <div class="card-header d-flex justify-content-between align-items-center">
            <h3 class="card-title mb-0">SQL Query Runner</h3>
            <span class="text-secondary small">Ctrl+Enter to run</span>
          </div>
          <div class="card-body">
            <textarea
              v-model="sqlQuery"
              rows="4"
              class="form-control font-monospace mb-2"
              @keydown.ctrl.enter.prevent="runQuery"
            ></textarea>
            <div class="d-flex justify-content-between align-items-center">
              <div class="d-flex gap-2">
                <button type="button" class="btn btn-primary btn-sm" @click="runQuery">
                  <IconPlayerPlay :size="15" class="me-1" />
                  {{ t("databases.runQuery") }}
                </button>
                <button
                  v-if="rows.length > 0"
                  type="button"
                  class="btn btn-outline-secondary btn-sm"
                  @click="exportJson"
                >
                  <IconDownload :size="15" class="me-1" />
                  Export JSON
                </button>
              </div>
              <span class="text-secondary small">{{ queryInfo }}</span>
            </div>
          </div>
        </div>

        <div v-if="rows.length > 0" class="card">
          <div class="table-responsive" style="max-height: 420px">
            <table class="table table-vcenter table-striped card-table">
              <thead>
                <tr>
                  <th v-for="col in columns" :key="col" class="font-monospace small">{{ col }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, idx) in rows" :key="idx">
                  <td v-for="col in columns" :key="col" class="font-monospace small text-truncate" style="max-width: 240px">
                    {{ row[col] }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
