/**
 * @jest-environment node
 */
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATIONS = path.resolve(__dirname, '../../db/migrations');

function run(sqlite: Database.Database, file: string) {
  const text = fs.readFileSync(path.join(MIGRATIONS, file), 'utf8');
  for (const statement of text.split('--> statement-breakpoint')) {
    if (statement.trim()) sqlite.exec(statement);
  }
}

describe('migration 0009_farm_profile', () => {
  it('keeps the farm code and makes it optional', () => {
    const sqlite = new Database(':memory:');
    try {
      const files = fs.readdirSync(MIGRATIONS).filter((file) => file.endsWith('.sql')).sort();
      const index = files.indexOf('0009_farm_profile.sql');
      files.slice(0, index).forEach((file) => run(sqlite, file));
      sqlite.exec("INSERT INTO farm_settings (id, farm_code) VALUES (1, 'ES140')");

      run(sqlite, files[index]);

      expect(sqlite.prepare('SELECT farm_code, name, province FROM farm_settings').all()).toEqual([
        { farm_code: 'ES140', name: null, province: null },
      ]);
      sqlite.exec("UPDATE farm_settings SET farm_code = NULL, name = 'La Posadilla' WHERE id = 1");
      expect(() => sqlite.exec("INSERT INTO farm_settings (id, name) VALUES (2, 'Otra')")).toThrow(/CHECK/);
    } finally {
      sqlite.close();
    }
  });
});
