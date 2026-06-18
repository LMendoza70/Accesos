const express = require('express');
const router = express.Router();
const multer = require('multer');
const ExcelJS = require('exceljs');
const QRCode = require('qrcode');
const { createCanvas, loadImage } = require('canvas');
const nodemailer = require('nodemailer');
const db = require('../config/database');

// Configuración de multer
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// Configuración del transportador de correos de Nodemailer
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    secure: process.env.SMTP_SECURE === 'true', // true para el puerto 465, false para otros (587)
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});

// Función de retraso (Delay) para evitar saturar el servidor SMTP
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Ruta principal (Menú de inicio)
router.get('/', (req, res) => {
    res.render('home');
});

// Ruta GET para mostrar el formulario (Dashboard de carga)
router.get('/dashboard', (req, res) => {
    res.render('dashboard');
});

// Ruta POST para recibir, procesar el Excel y enviar correos
router.post('/upload-excel', upload.single('excelFile'), async (req, res) => {
    if (!req.file) {
        return res.render('dashboard', { error: 'Por favor, selecciona un archivo Excel para subir.' });
    }

    try {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(req.file.buffer);
        const worksheet = workbook.worksheets[0];
        
        let pasesGenerados = 0;
        let correosEnviados = 0;
        const listaMatriculas = [];

        // Leer el archivo Excel (Columna 1: Matrícula, Columna 2: Nombre)
        worksheet.eachRow((row, rowNumber) => {
            // Saltamos la fila 1 si parece ser el encabezado
            if (rowNumber === 1 && String(row.getCell(1).value).toLowerCase().includes('matricula')) return;

            const celdaMat = row.getCell(1).value;
            const celdaNom = row.getCell(2).value;
            
            if (celdaMat) {
                const matricula = String(celdaMat).trim();
                const nombre = celdaNom ? String(celdaNom).trim() : 'Estudiante';
                if (matricula.length > 0) {
                    listaMatriculas.push({ matricula, nombre });
                }
            }
        });

        // 1. INSERCIÓN EN LA BASE DE DATOS
        const insertStmt = db.prepare(`
            INSERT OR IGNORE INTO pases (codigo, matricula, correo, utilizado) 
            VALUES (?, ?, ?, 0)
        `);

        const insertMany = db.transaction((lista) => {
            for (const item of lista) {
                const mat = item.matricula;
                const nom = item.nombre;
                const correo = `${mat}@uthh.edu.mx`;
                insertStmt.run(`${mat}-1-${nom}`, mat, correo);
                insertStmt.run(`${mat}-2-${nom}`, mat, correo);
                pasesGenerados += 2;
            }
        });
        
        // Ejecutar transacciones
        insertMany(listaMatriculas);
        console.log(`Pases guardados en BD: ${pasesGenerados}`);

        // Función para generar QR más grande con texto al pie
        const generarQRConTexto = async (codigo, textoPie) => {
            const qrBuffer = await QRCode.toBuffer(codigo, { width: 400, margin: 2 });
            const qrImage = await loadImage(qrBuffer);
            
            const canvas = createCanvas(qrImage.width, qrImage.height + 60);
            const ctx = canvas.getContext('2d');
            
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(qrImage, 0, 0);
            
            ctx.font = 'bold 22px Arial';
            ctx.fillStyle = '#000000';
            ctx.textAlign = 'center';
            ctx.fillText(textoPie, canvas.width / 2, qrImage.height + 40);
            
            return canvas.toBuffer('image/png');
        };

        // 2. GENERACIÓN DE QR Y ENVÍO DE CORREOS
        for (const item of listaMatriculas) {
            const mat = item.matricula;
            const nom = item.nombre;
            const codigo1 = `${mat}-1-${nom}`;
            const codigo2 = `${mat}-2-${nom}`;
            const correoDestino = `${mat}@uthh.edu.mx`;

            try {
                // Generar códigos QR en formato Buffer dibujados con Canvas
                const textoPie = `${mat} - ${nom}`;
                const qrBuffer1 = await generarQRConTexto(codigo1, textoPie);
                const qrBuffer2 = await generarQRConTexto(codigo2, textoPie);

                // Configurar las opciones del correo
                const mailOptions = {
                    from: `"Control de Accesos" <${process.env.SMTP_USER}>`,
                    to: correoDestino,
                    subject: 'Tus Pases QR para el Evento',
                    html: `
                        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px; background-color: #ffffff;">
                            <div style="text-align: center; border-bottom: 2px solid #3498db; padding-bottom: 15px; margin-bottom: 20px;">
                                <h2 style="color: #2c3e50; margin: 0;">Control de Accesos Institucional</h2>
                            </div>
                            <p style="color: #34495e; font-size: 16px;">Hola <strong>${nom} (${mat})</strong>,</p>
                            <p style="color: #34495e; font-size: 16px;">Adjunto a este correo encontrarás tus pases de acceso generados exitosamente.</p>
                            <p style="color: #34495e; font-size: 16px;">Por favor, <strong>descarga las dos imágenes de los códigos QR</strong> que se encuentran adjuntas y preséntalas en los filtros de acceso correspondientes.</p>
                            <br>
                            <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; text-align: center;">
                                <p style="color: #e74c3c; font-size: 14px; margin: 0;"><strong>Importante:</strong> Estos pases son personales e intransferibles.</p>
                            </div>
                            <p style="color: #95a5a6; font-size: 12px; margin-top: 30px; text-align: center; border-top: 1px solid #e0e0e0; padding-top: 15px;">
                                Este es un mensaje automático, por favor no respondas a este correo.
                            </p>
                        </div>
                    `,
                    attachments: [
                        {
                            filename: 'pase-1.png',
                            content: qrBuffer1
                        },
                        {
                            filename: 'pase-2.png',
                            content: qrBuffer2
                        }
                    ]
                };

                // Enviar el correo
                await transporter.sendMail(mailOptions);
                correosEnviados++;
                console.log(`[EXITO] Correo enviado a: ${correoDestino}`);

                // Pausar 1000 milisegundos (1 segundo) antes de enviar el siguiente correo
                await delay(1000);

            } catch (mailError) {
                console.error(`[ERROR] No se pudo enviar el correo a ${correoDestino}:`, mailError);
                // No detenemos el bucle, simplemente registramos el error y continuamos con el siguiente
            }
        }

        res.render('dashboard', { success: `¡Proceso Finalizado! Se registraron ${pasesGenerados} pases en la base de datos y se enviaron correos a ${correosEnviados} estudiantes exitosamente.` });
        
    } catch (error) {
        console.error('Error general durante el procesamiento:', error);
        res.render('dashboard', { error: 'Ocurrió un error inesperado durante el proceso. Por favor, revisa la consola del servidor para más detalles.' });
    }
});

// Ruta GET para mostrar la pantalla del escáner
router.get('/scanner', (req, res) => {
    res.render('scanner');
});

// Ruta POST para validar un pase desde AJAX
router.post('/validar-pase', (req, res) => {
    const { codigo } = req.body;

    if (!codigo) {
        return res.status(400).json({ success: false, message: 'No se escaneó ningún código.' });
    }

    try {
        // Buscar el pase por el código exacto
        const pase = db.prepare('SELECT * FROM pases WHERE codigo = ?').get(codigo);

        if (!pase) {
            return res.json({ success: false, message: 'El pase no existe o es inválido.' });
        }

        if (pase.utilizado === 1) {
            return res.json({ 
                success: false, 
                message: `Pase YA UTILIZADO.\nFecha de registro: ${pase.fecha_uso}` 
            });
        }

        // Si existe y no está utilizado, cambiamos el status a 1 y guardamos la fecha/hora
        const fechaActual = new Date().toLocaleString('es-MX');
        db.prepare('UPDATE pases SET utilizado = 1, fecha_uso = ? WHERE codigo = ?').run(fechaActual, codigo);

        return res.json({ 
            success: true, 
            message: `Bienvenido/a.\nMatrícula: ${pase.matricula}` 
        });

    } catch (error) {
        console.error('Error al validar pase en DB:', error);
        return res.status(500).json({ success: false, message: 'Error interno de validación.' });
    }
});

module.exports = router;
