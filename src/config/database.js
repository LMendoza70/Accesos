const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Nos aseguramos de que el directorio data exista
const dataDir = path.resolve(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// Definimos la ruta de la base de datos
const dbPath = path.join(dataDir, 'accesos.db');

// Inicializamos la conexión a la base de datos
const db = new Database(dbPath, { verbose: console.log });

// Creamos la tabla 'pases' si no existe
const initDb = () => {
  const createTableStmt = `
    CREATE TABLE IF NOT EXISTS pases (
      codigo TEXT PRIMARY KEY,
      matricula TEXT NOT NULL,
      correo TEXT NOT NULL,
      utilizado INTEGER DEFAULT 0 CHECK(utilizado IN (0, 1)),
      fecha_uso DATETIME
    )
  `;
  
  try {
    db.exec(createTableStmt);
    console.log('Base de datos SQLite inicializada y tabla "pases" verificada/creada correctamente.');
  } catch (error) {
    console.error('Error al inicializar la base de datos:', error);
  }
};

initDb();

module.exports = db;
