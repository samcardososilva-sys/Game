-- Protocolo Cinza (Turno Crítico) — Esquema SQLite (dossier_sqlite.db)
-- Compatível com Room Android e godot-sqlite em produção.

CREATE TABLE IF NOT EXISTS campaign_acts (
    actNumber INTEGER PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    district TEXT NOT NULL,
    briefing TEXT NOT NULL,
    primaryObjective TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'AVAILABLE',
    moralChoice TEXT NOT NULL DEFAULT 'NONE',
    aftermathNote TEXT NOT NULL,
    bestScore INTEGER NOT NULL DEFAULT 0,
    bestTimeSeconds INTEGER NOT NULL DEFAULT 0,
    recommendedCycle TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS department_reputation (
    departmentId TEXT PRIMARY KEY NOT NULL,
    displayName TEXT NOT NULL,
    score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 100),
    statusLabel TEXT NOT NULL,
    operationsCount INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS evidences (
    id TEXT PRIMARY KEY NOT NULL,
    code TEXT NOT NULL UNIQUE,
    actNumber INTEGER NOT NULL,
    title TEXT NOT NULL,
    sector TEXT NOT NULL,
    description TEXT NOT NULL,
    discovered INTEGER NOT NULL DEFAULT 0,
    discoveredAtMillis INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY(actNumber) REFERENCES campaign_acts(actNumber)
);

CREATE TABLE IF NOT EXISTS garage_presets (
    vehicleClass TEXT PRIMARY KEY NOT NULL,
    presetName TEXT NOT NULL,
    torqueCurve REAL NOT NULL DEFAULT 1.0,
    gearRatio REAL NOT NULL DEFAULT 1.0,
    suspensionHeight REAL NOT NULL DEFAULT 0.5,
    suspensionStiffness REAL NOT NULL DEFAULT 0.8,
    tireCompound TEXT NOT NULL DEFAULT 'CHUVA_PRO',
    specialPrimary REAL NOT NULL DEFAULT 0.8,
    specialSecondary REAL NOT NULL DEFAULT 0.75,
    sirenPattern TEXT NOT NULL DEFAULT 'VARREDURA',
    fleetWearPercent INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lan_match_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
    actNumber INTEGER NOT NULL,
    modeId TEXT NOT NULL,
    operatorClass TEXT NOT NULL,
    policeScore INTEGER NOT NULL,
    fireScore INTEGER NOT NULL,
    syndicateScore INTEGER NOT NULL,
    fleetIntegrityPercent INTEGER NOT NULL,
    evidencesFound INTEGER NOT NULL,
    durationSeconds INTEGER NOT NULL,
    avgPingMs INTEGER NOT NULL,
    moralOutcome TEXT NOT NULL,
    playedAtMillis INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_evidences_act ON evidences(actNumber);
CREATE INDEX IF NOT EXISTS idx_match_records_time ON lan_match_records(playedAtMillis DESC);
