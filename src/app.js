require('dotenv').config();
const express = require('express');
const path = require('path');

// Importar y conectar la base de datos
const db = require('./config/database');

const app = express();
const PORT = process.env.PORT || 3000;

// Configuración de EJS como motor de plantillas
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Archivos estáticos en la carpeta public
app.use(express.static(path.join(__dirname, '../public')));

// Importar las rutas
const indexRouter = require('./routes/index');

// Usar el enrutador
app.use('/', indexRouter);

// Arrancar el servidor
app.listen(PORT, () => {
  console.log(`Servidor Express ejecutándose en http://localhost:${PORT}`);
});
