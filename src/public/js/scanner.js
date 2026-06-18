document.addEventListener('DOMContentLoaded', () => {
    const usbInput = document.getElementById('usb-input');
    const statusMsg = document.getElementById('status-msg');
    let isProcessing = false; // Semáforo

    // Forzar el foco en el input USB si se hace clic fuera del área del lector
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#reader')) {
            usbInput.focus();
        }
    });

    // 1. Captura del escáner USB físico
    usbInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault(); 
            const code = usbInput.value.trim();
            if (code) {
                validarCodigo(code);
            }
        }
    });

    // 2. Inicialización de la cámara con html5-qrcode
    // Volvemos a la clase "Scanner" que es más estable en navegadores porque
    // requiere que el usuario haga clic, lo cual desbloquea los permisos de video en Chrome/Edge.
    try {
        let html5QrcodeScanner = new Html5QrcodeScanner(
            "reader",
            { 
                fps: 20, 
                qrbox: { width: 250, height: 250 },
                experimentalFeatures: {
                    useBarCodeDetectorIfSupported: true
                }
            },
            false
        );
        html5QrcodeScanner.render(onScanSuccess, onScanFailure);
    } catch (e) {
        document.getElementById('reader').innerHTML = `<p style="padding: 20px; color: red;"><b>Error al inicializar cámara:</b><br>${e.message}<br><br>Revisa tu conexión a internet, es necesaria para descargar la librería del QR.</p>`;
        console.error("Error al cargar el módulo de cámara:", e);
    }

    function onScanSuccess(decodedText, decodedResult) {
        if (!isProcessing) {
            validarCodigo(decodedText);
        }
    }

    function onScanFailure(error) {
        // Ignorar fallos continuos cuando no hay QR enfrente
    }

    // 3. Lógica AJAX para validar el código
    async function validarCodigo(codigo) {
        if (isProcessing) return;
        isProcessing = true;
        
        // Limpiamos el input
        usbInput.value = '';

        try {
            const response = await fetch('/validar-pase', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ codigo })
            });

            // Parsear JSON
            const data = await response.json();

            // Desplegar visualmente la respuesta
            if (data.success) {
                mostrarResultado(true, `¡Acceso Permitido!\n${data.message}`);
            } else {
                mostrarResultado(false, `¡Denegado!\n${data.message}`);
            }

        } catch (error) {
            console.error('Error en fetch (/validar-pase):', error);
            mostrarResultado(false, 'Error de conexión con el servidor.');
        }
    }

    // 4. Retroalimentación Visual Inmediata
    function mostrarResultado(esValido, mensaje) {
        const body = document.body;
        
        statusMsg.innerHTML = mensaje.replace(/\n/g, '<br>');
        statusMsg.style.display = 'block';

        if (esValido) {
            body.classList.add('bg-success');
            statusMsg.style.backgroundColor = '#d4edda';
            statusMsg.style.color = '#155724';
            statusMsg.style.border = '1px solid #c3e6cb';
        } else {
            body.classList.add('bg-error');
            statusMsg.style.backgroundColor = '#f8d7da';
            statusMsg.style.color = '#721c24';
            statusMsg.style.border = '1px solid #f5c6cb';
        }

        setTimeout(() => {
            body.classList.remove('bg-success', 'bg-error');
            statusMsg.style.display = 'none';
            isProcessing = false; 
            usbInput.focus();
        }, 1500);
    }
});
