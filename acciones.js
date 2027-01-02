
// Detiene cualquier escáner de cámara que haya quedado activo (evita que se quede
// usando la cámara al cambiar de sección/tab y bloquee el siguiente escaneo)
function detenerTodosLosEscaneres() {
    (window._scanners || []).forEach(fn => {
        try {
            fn();
        } catch (e) {
            console.error("Error al detener escáner:", e);
        }
    });
}

// FUNNY, administradores (1) e inventarios (3): recordar la última pantalla para volver a ella al entrar otra vez
function recordarPantalla() {
    const s = JSON.parse(localStorage.getItem("session") || "{}");
    return empresa === "FUNNY" && (s.userRole === "1" || s.userRole === "3");
}
function clavePantalla() {
    const s = JSON.parse(localStorage.getItem("session") || "{}");
    return `ultimaPantalla_${empresa}_${s.user || ""}`;
}

function showSection(sectionId) {
    if (recordarPantalla()) localStorage.setItem(clavePantalla(), sectionId);
    detenerTodosLosEscaneres();
    document.querySelectorAll('section').forEach(section => section.style.display = 'none');
    document.getElementById(sectionId).style.display = 'block';
    // El listado de inventario (2+ MB) se descarga solo al abrirlo, no al iniciar ni tras cada guardado
    if (sectionId === 'registrosInv' && inventarioDesactualizado) fetchData2();
    if (sectionId === 'traslados' && typeof trAbrir === 'function') trAbrir();
}

// Notificación breve no bloqueante, para reemplazar los alert() de validación/éxito
// (los mensajes de error técnico siguen usando alert() tal cual, sin cambios).
function mostrarToast(mensaje, tipo = 'info') {
    let contenedor = document.getElementById('toast-container');
    if (!contenedor) {
        contenedor = document.createElement('div');
        contenedor.id = 'toast-container';
        document.body.appendChild(contenedor);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${tipo}`;
    toast.textContent = mensaje;
    contenedor.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('mostrar'));
    setTimeout(() => {
        toast.classList.remove('mostrar');
        setTimeout(() => toast.remove(), 250);
    }, 3000);
}

// Modal de confirmación (reemplaza confirm()). Devuelve una Promise<boolean>.
function confirmarAccion(mensaje) {
    return new Promise((resolve) => {
        const modal = document.getElementById('confirmModal');
        const mensajeEl = document.getElementById('confirmModalMensaje');
        const btnSi = document.getElementById('confirmModalSi');
        const btnNo = document.getElementById('confirmModalNo');
        if (!modal || !mensajeEl || !btnSi || !btnNo) {
            // Respaldo por si el modal no existe en esta página
            resolve(confirm(mensaje));
            return;
        }
        mensajeEl.textContent = mensaje;
        modal.style.display = 'flex';

        function limpiar(resultado) {
            modal.style.display = 'none';
            btnSi.removeEventListener('click', onSi);
            btnNo.removeEventListener('click', onNo);
            resolve(resultado);
        }
        function onSi() { limpiar(true); }
        function onNo() { limpiar(false); }

        btnSi.addEventListener('click', onSi);
        btnNo.addEventListener('click', onNo);
    });
}

// Muestra/oculta el badge de "pedido pendiente" en la pestaña de Cliente 1/2/3
function actualizarBadgePedido(tab, cantidad) {
    const badge = document.getElementById('badge-' + tab);
    if (!badge) return;
    if (cantidad > 0) {
        badge.textContent = cantidad;
        badge.classList.add('mostrar');
    } else {
        badge.classList.remove('mostrar');
    }
}

// Actualiza el título "Pedido de Cliente X" agregando el código del cliente
// seleccionado (codCliente1/2/3), o "CLIENTE" si todavía no se ha elegido ninguno.
function actualizarTituloPedido(tabId) {
    const tituloPedido = document.getElementById('tituloPedido');
    if (!tituloPedido) return;
    if (tabId === 'venta1') {
        tituloPedido.textContent = 'Pedido de Cliente 1 - ' + (codCliente1 || 'CLIENTE');
    } else if (tabId === 'venta2') {
        tituloPedido.textContent = 'Pedido de Cliente 2 - ' + (codCliente2 || 'CLIENTE');
    } else if (tabId === 'venta3') {
        tituloPedido.textContent = 'Pedido de Cliente 3 - ' + (codCliente3 || 'CLIENTE');
    }
}

// Si el usuario borra a mano el nombre del cliente (después de haber seleccionado uno),
// se entiende que quiere quitarlo, así que el código vuelve a "CLIENTE" por defecto.
document.getElementById('nombreCliente4').addEventListener('input', function () {
    if (this.value.trim() === '' && codCliente1 !== 'CLIENTE') {
        codCliente1 = 'CLIENTE';
        localStorage.setItem('codCliente1', codCliente1);
        actualizarTituloPedido('venta1');
    }
});
document.getElementById('nombreCliente6').addEventListener('input', function () {
    if (this.value.trim() === '' && codCliente2 !== 'CLIENTE') {
        codCliente2 = 'CLIENTE';
        localStorage.setItem('codCliente2', codCliente2);
        actualizarTituloPedido('venta2');
    }
});
document.getElementById('nombreCliente7').addEventListener('input', function () {
    if (this.value.trim() === '' && codCliente3 !== 'CLIENTE') {
        codCliente3 = 'CLIENTE';
        localStorage.setItem('codCliente3', codCliente3);
        actualizarTituloPedido('venta3');
    }
});

const codigoInput = document.getElementById('codigo');
const internoCheckbox = document.getElementById('interno');
const boton1 = document.getElementById('start-scan');
const boton2 = document.getElementById('stop-scan');
internoCheckbox.addEventListener('change', () => {

    if (internoCheckbox.checked) {
        codigoInput.required = false; // Desactiva el atributo 'required'
        codigoInput.value = ''; // Limpia el valor del campo
        codigoInput.disabled = true; // Opcional: Desactiva el campo
        boton1.disabled = true;
        boton2.disabled = true;
    } else {
       // codigoInput.required = true; // Activa el atributo 'required'
        codigoInput.disabled = false; // Habilita el campo nuevamente
        boton1.disabled = false;
        boton2.disabled = false;
    }
});
document.getElementById('sucursal').addEventListener('change', function() {
    localStorage.setItem("sucursal", this.value);
});

    // Obtener el elemento <select>
    const sucursalSelect = document.getElementById("sucursal4");

    // Agregar un evento para detectar cambios en el valor del select
    sucursalSelect.addEventListener("change", function() {
        ActualizaCortes();  // Ejecutar la función cuando cambia el valor
    });

// Mostrar la sección de bienvenida por defecto cuando se carga la página
document.addEventListener('DOMContentLoaded', () => {
    const session = JSON.parse(localStorage.getItem("session") || "{}");
    user = session.user;

    if (!session.isLoggedIn) {
        window.location.href = "index.html";
        return;
    }
    document.getElementById("ff").setAttribute("value", new Date().toISOString().split('T')[0]);
    document.getElementById("ffCot").setAttribute("value", new Date().toISOString().split('T')[0]);
    document.getElementById("fiCot").value = new Date(new Date().setDate(new Date().getDate() - 1)).toISOString().split('T')[0];
    // leer antes de mostrar la pantalla por defecto (showSection la sobrescribe)
    const pantallaGuardada = recordarPantalla() ? localStorage.getItem(clavePantalla()) : null;


    if (empresa==="FARMA") showSection('inventario');
    if (empresa==="FUNNY") showSection('ventas');
    if (empresa==="DISPROSAL") showSection('ventas');
    if (empresa==="DISPROAGRO") showSection('ventas');
    if (empresa==="PSS") showSection('inventario');
    if (empresa==="AMIGO") showSection('register');
    if (empresa==="MMAG") showSection('ventas');
    if (empresa==="FUNNY") document.getElementById("precio4").readOnly = true;
    if (empresa==="FUNNY") document.getElementById("precio6").readOnly = true;
    if (empresa==="FUNNY") document.getElementById("precio7").readOnly = true;
    if (empresa==="FUNNY") document.getElementById("precioPe").readOnly = true;
    if (empresa==="PSS") configurarPSSVentas();

    // if (empresa==="FUNNY") document.getElementById("precioPe").readOnly = true;
        document.getElementById("modalContra").style.display = "none";
  // Ocultar por defecto
  document.getElementById("facturacion1").style.display = "none";
  document.getElementById("cierre1").style.display = "none";
  document.getElementById("register1").style.display = "none";
  document.getElementById("inventario1").style.display = "none";
  document.getElementById("registrosInv1").style.display = "none";
  document.getElementById("cotizaciones1").style.display = "none";
  document.getElementById("das").style.display = "none";
  // Traslados (traslados.js): solo FUNNY, administradores e inventarios
  document.getElementById("traslados1").style.display = (empresa === "FUNNY" && (session.userRole === "1" || session.userRole === "3")) ? "block" : "none";

    if (session.userRole === "1" ) {
        document.getElementById("facturacion1").style.display = "block";
        document.getElementById("cierre1").style.display = "block";
        document.getElementById("register1").style.display = "block";
        document.getElementById("inventario1").style.display = "block";
        document.getElementById("registrosInv1").style.display = "block";
        document.getElementById("cotizaciones1").style.display = "block";

        if(empresa == "DISPROSAL" || empresa == "DISPROAGRO" ) {

            
        }
        else{        document.getElementById("das").style.display = "block"; }
        
    } 
    if (session.userRole === "3" ) {
        document.getElementById("register1").style.display = "block";
        document.getElementById("inventario1").style.display = "block";
        document.getElementById("registrosInv1").style.display = "block";
         } 

         if (session.userRole === "2" ) {
            if (empresa!=="FUNNY")  document.getElementById("cotizaciones1").style.display = "block";
        }
    // Volver a la última pantalla, si existe y el menú la permite para este usuario
    if (pantallaGuardada && pantallaGuardada !== "ventas" && document.getElementById(pantallaGuardada)) {
        const opcion = document.getElementById(pantallaGuardada + "1");
        if (!opcion || opcion.style.display !== "none") showSection(pantallaGuardada);
    }
    localStorage.setItem("ventana", "venta1")
   // localStorage.removeItem("pedidoTabla2")
    pedidoTabla =  JSON.parse(localStorage.getItem("pedidoTabla") || ["{}"]);
    pedidoTabla2 =  JSON.parse(localStorage.getItem("pedidoTabla2") || "{}");
    pedidoTabla3 =  JSON.parse(localStorage.getItem("pedidoTabla3") || "{}");
    sucursalTabla =  JSON.parse(localStorage.getItem("sucursalTabla") || "{}");
    categoriaTabla =  JSON.parse(localStorage.getItem("categoriaTabla") || "{}");
    clienteTabla =  JSON.parse(localStorage.getItem("clienteTabla") || "{}");
    codCliente1 = localStorage.getItem("codCliente1") || "CLIENTE"
    codCliente2 = localStorage.getItem("codCliente2") || "CLIENTE"
    codCliente3 = localStorage.getItem("codCliente3") || "CLIENTE"
    actualizarTituloPedido(localStorage.getItem("ventana") || "venta1");

//   if (session.userRole === "1" ) {
//         fetchDataExistenciaTotal();
//         fetchDataCxC();
//         fetchDataCxP();

//   }
      
            // pedidoTabla3 = pedidoTabla
            // codCliente3 = "CLIENTE"
            // alert("Se copio pedido 1 al 3")
             
    try {
    if (pedidoTabla.length > 0) {
        // Si hay datos, recuperar y procesar la tabla
        recuperarTabla(pedidoTabla);
        document.getElementById("btnGuardarPedido").style.display = "flex";
        document.getElementById("btnCancelarPedido").style.display = "flex";
    } else {
        // Si no hay datos, inicializar pedidoTabla como un arreglo vacío
        document.getElementById("btnGuardarPedido").style.display = "none";
        document.getElementById("btnCancelarPedido").style.display = "none";
        pedidoTabla = [];
    }
    actualizarBadgePedido('venta1', pedidoTabla.length);
    if (pedidoTabla2.length > 0) {
        // Si hay datos, recuperar y procesar la tabla
        document.getElementById("btnGuardarPedido2").style.display = "flex";
        document.getElementById("btnCancelarPedido2").style.display = "flex";
        recuperarTabla2(pedidoTabla2);
    } else {
        // Si no hay datos, inicializar pedidoTabla como un arreglo vacío
        document.getElementById("btnGuardarPedido2").style.display = "none";
        document.getElementById("btnCancelarPedido2").style.display = "none";
        pedidoTabla2 = [];
    }
    actualizarBadgePedido('venta2', pedidoTabla2.length);
    if (pedidoTabla3.length > 0) {
        // Si hay datos, recuperar y procesar la tabla
        document.getElementById("btnGuardarPedido3").style.display = "flex";
        document.getElementById("btnCancelarPedido3").style.display = "flex";
        recuperarTabla3(pedidoTabla3);
    } else {
        // Si no hay datos, inicializar pedidoTabla como un arreglo vacío
        document.getElementById("btnGuardarPedido3").style.display = "none";
        document.getElementById("btnCancelarPedido3").style.display = "none";
        pedidoTabla3 = [];
    }
    actualizarBadgePedido('venta3', pedidoTabla3.length);

    if(empresa==="FUNNY") {
        document.getElementById("month").style.display = "none";
        document.getElementById("year").style.display = "none";
        document.getElementById("lote").style.display = "none";
        document.getElementById("monthL").style.display = "none";
        document.getElementById("yearL").style.display = "none";
        document.getElementById("loteL").style.display = "none";
        document.getElementById("precioPublicoL").style.display = "none";
        document.getElementById("precioPublico").style.display = "none";
        // Inventario: botón para buscar por descripción
        document.getElementById("btnbuscarNombre").style.display = "";
    } else if (empresa === "PSS") {
        // Captura de inventario: sin Mes, Año ni Precio
        ["month", "monthL", "year", "yearL", "precioPublico", "precioPublicoL"]
            .forEach(id => document.getElementById(id).style.display = "none");
        // Lote: lista desplegable con los lotes SAP del artículo
        document.getElementById("lote").style.display = "none";
        document.getElementById("loteSap").style.display = "";
        document.getElementById("loteL").htmlFor = "loteSap";
        document.getElementById("btnbuscarNombre").style.display = "";
        // Unidad de medida (solo lectura, viene del producto)
        document.getElementById("unidadMedida2L").style.display = "";
        document.getElementById("unidadMedida2").style.display = "";
        // Unidades por caja: oculto, siempre 1
        const unidadCon = document.getElementById("unidadCon");
        unidadCon.required = false;
        unidadCon.value = "1";
        unidadCon.closest(".container").style.display = "none";
        // Al limpiar el formulario, quitar los lotes del artículo anterior
        document.getElementById("formInventario").addEventListener("reset", () => {
            document.getElementById("loteSap").innerHTML = '<option value="ND">Sin lote (ND)</option>';
        });
    } else {
        document.getElementById("tipoPrecio4").style.display = "none";
        document.getElementById("tipoPrecio6").style.display = "none";
        document.getElementById("tipoPrecio7").style.display = "none";
        document.getElementById("lblTipo4").style.display = "none";
        document.getElementById("lblTipo6").style.display = "none";
        document.getElementById("lblTipo7").style.display = "none";
    }

} catch (error) {
    // Código para manejar el error
    console.error("Ha ocurrido un error:", error.message);
} finally {
    // Código que se ejecuta siempre
    console.log("Bloque finally ejecutado.");
}

try {

    const cargaInicialIndicador = document.getElementById('cargaInicialIndicador');
    if (cargaInicialIndicador) cargaInicialIndicador.classList.add('mostrar');
    Promise.allSettled([
        cargarCategorias(),
        fetchData(),
        fetchPrivilegios(),
        cargarSucursales(),
        cargarClientes()
    ]).then(() => {
        if (cargaInicialIndicador) cargaInicialIndicador.classList.remove('mostrar');
    });

    // El listado de inventario ya no se descarga al iniciar: se carga al abrir Registros Inv. (ver showSection)
    pintarMisRegistrosInv(); // "Mis últimos registros" debajo de Captura de inventario
      document.title = 'Evolution-- Usuario: ' + session.user;


    document.getElementById("ubicacion").value =  localStorage.getItem("ubicacion")
} catch (error) {
    console.error("Ha ocurrido un error:", error.message);
} finally {
    // Código que se ejecuta siempre
    console.log("Bloque finally ejecutado.");
}

  
});


let cameraStream;
const videoElement = document.getElementById("camera-preview");
const cameraContainer = document.getElementById("camera-container");
const inputCodigo = document.getElementById("codigo");

let codeReader;

async function iniciarEscaneo() {
    try {
        // Mostrar el contenedor
        cameraContainer.style.display = "block";

        // Obtener dispositivos de video
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter(device => device.kind === "videoinput");

        if (videoDevices.length === 0) {
            alert("No se encontraron cámaras en el dispositivo.");
            cameraContainer.style.display = "none";
            return;
        }

        // Intentar usar primero la cámara trasera
        let selectedDeviceId;
        const backCamera = videoDevices.find(device => device.label.toLowerCase().includes("back"));

        if (backCamera) {
            selectedDeviceId = backCamera.deviceId;
        } else {
            // Si no hay cámara trasera, usar la primera disponible
            selectedDeviceId = videoDevices[0].deviceId;
        }

        // Intentar obtener acceso a la cámara
        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: selectedDeviceId }
        });

        // Verificar si el flujo de cámara fue exitoso
        if (cameraStream) {
            console.log("Cámara accesada exitosamente", cameraStream);
            videoElement.srcObject = cameraStream;
            videoElement.play();
            // Crear una instancia del lector de códigos de ZXing
            
            codeReader = new ZXing.BrowserMultiFormatReader();
            detectarCodigoDeBarras();
        } else {
            throw new Error("No se pudo acceder al flujo de la cámara.");
        }
    } catch (error) {
        console.error("Error al iniciar el escaneo:", error);

        if (error instanceof DOMException) {
            console.error("Detalles del error:", error.message, error.name);
        }

        // Verificar el tipo de error
        if (error.name === "NotAllowedError") {
            alert("El navegador necesita permisos para acceder a la cámara. Por favor, otórgales permisos.");
        } else if (error.name === "NotFoundError") {
            alert("No se encontraron cámaras disponibles.");
        } else if (error.name === "NotReadableError") {
            alert("La cámara está siendo utilizada por otra aplicación.");
            //detenerEscaneo();
        } else if (error.name === "AbortError") {
            alert("El acceso a la cámara fue cancelado.");
           
        } else {
            alert("No se pudo acceder a la cámara. Verifica los permisos.");
        }

        // Ocultar el contenedor de la cámara
        cameraContainer.style.display = "none";
    }
}

async function detectarCodigoDeBarras() {
    try {
        const result = await codeReader.decodeOnceFromVideoDevice(undefined, videoElement);
        if (result) {
            console.log("Código detectado:", result.text);
            inputCodigo.value = result.text;
            emitirPitido();
            detenerEscaneo();
        }
    } catch (error) {
        console.error("Error al detectar el código:", error);
        requestAnimationFrame(detectarCodigoDeBarras); // Sigue buscando
    }
}

function detenerEscaneo() {
    // Detener la cámara
    if (cameraStream) {
        const tracks = cameraStream.getTracks();
        tracks.forEach(track => track.stop());
    }

    // Ocultar el contenedor de la cámara
    cameraContainer.style.display = "none";

    // Detener la reproducción del video
    videoElement.pause();
    videoElement.srcObject = null;

    // Detener el lector de ZXing
    if (codeReader) {
        codeReader.reset();
    }
}

function emitirPitido() {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.type = "sine"; // Tipo de onda (senoidal para un tono básico)
    oscillator.frequency.setValueAtTime(1000, audioContext.currentTime); // Frecuencia en Hz (1000 es un tono típico)
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    // Configuración de duración del pitido
    gainNode.gain.setValueAtTime(1, audioContext.currentTime); // Volumen inicial
    gainNode.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.2); // Disminuye el volumen
    oscillator.start(audioContext.currentTime); // Inicia el sonido
    oscillator.stop(audioContext.currentTime + 0.2); // Detiene el sonido después de 0.2 segundos
}




const inputArchivo = document.getElementById('archivo');
const btnQuitar = document.getElementById('btn-quitar');
const inputArchivoEdit = document.getElementById('archivoEdit');
const btnQuitarEdit = document.getElementById('btn-quitarEdit');

// Mostrar el botón "Quitar" si se selecciona un archivo
inputArchivo.addEventListener('change', function () {
    if (this.files && this.files.length > 0) {
        btnQuitar.style.display = 'inline-block';
    }
});

// Quitar el archivo seleccionado
btnQuitar.addEventListener('click', function () {
    inputArchivo.value = ''; // Resetear el campo de archivo
    btnQuitar.style.display = 'none'; // Ocultar el botón
    IMAGEN=null;
});

// Mostrar el botón "Quitar" si se selecciona un archivo
inputArchivoEdit.addEventListener('change', function () {
    if (this.files && this.files.length > 0) {
        btnQuitarEdit.style.display = 'inline-block';
    }
});

// Quitar el archivo seleccionado
btnQuitarEdit.addEventListener('click', function () {
    inputArchivoEdit.value = ''; // Resetear el campo de archivo
    btnQuitarEdit.style.display = 'none'; // Ocultar el botón
    IMAGENEDIT=null;
});




document.getElementById('formRegistrar').addEventListener('submit', function(event) {
    event.preventDefault(); // Evita el envío tradicional del formulario
    saveArticulo(); // Llama a la función para registrar al alumno
});

// Al limpiar el formulario de alta también se ocultan y vacían las baterías
document.getElementById('formRegistrar').addEventListener('reset', function() {
    limpiarBaterias('incluyeBaterias', 'bateriasFilas');
});


document.getElementById('formInventario').addEventListener('submit', function(event) {
    event.preventDefault(); // Evita el envío tradicional del formulario
    saveInventario(); // Llama a la función para registrar al alumno
});

// Añadir un "event listener" para el evento 'change'
tipoPrecio4.addEventListener('change', function() {
    if (empresa === "PSS") { sincronizarDescuento("4"); return; }
    const productoCodigo =  buscarProducto(document.getElementById("codigo4").value );
    actualizarCampos4(productoCodigo)

});
tipoPrecio6.addEventListener('change', function() {
    if (empresa === "PSS") { sincronizarDescuento("6"); return; }
    const productoCodigo =  buscarProducto(document.getElementById("codigo6").value );
    actualizarCampos6(productoCodigo)
});
tipoPrecio7.addEventListener('change', function() {
    if (empresa === "PSS") { sincronizarDescuento("7"); return; }
    const productoCodigo =  buscarProducto(document.getElementById("codigo7").value );
    actualizarCampos7(productoCodigo)
});
document.getElementById('formVentas').addEventListener('submit', function(event) {
    event.preventDefault(); // Evita el envío tradicional del formulario
    document.getElementById("btnGuardarPedido").style.display = "flex";
    document.getElementById("btnCancelarPedido").style.display = "flex";
    const productoCodigo = buscarProducto(document.getElementById("codigo4").value);
    if (productoCodigo) {
        // Si encuentra el producto por código
        if(empresa =="MMAG") {
            if(parseFloat(productoCodigo.COSTO_PROMEDIO)-(parseFloat(document.getElementById("precio4").value)/1.13) > 0){
                mostrarToast('Producto ESTA abajo del costo', 'advertencia');
                guardarTabla();
            } else  guardarTabla();

        } else  guardarTabla(); // Llama a la función para registrar al alumno

       
    } else {
        mostrarToast('Producto no existe en la base de datos', 'advertencia');
    }
});

document.getElementById('formVentas2').addEventListener('submit', function(event) {
    event.preventDefault(); // Evita el envío tradicional del formulario
    document.getElementById("btnGuardarPedido2").style.display = "flex";
    document.getElementById("btnCancelarPedido2").style.display = "flex";
    const productoCodigo = buscarProducto(document.getElementById("codigo6").value);
       if (productoCodigo) {
        // Si encuentra el producto por código
        if(empresa =="MMAG") {
            if(parseFloat(productoCodigo.COSTO_PROMEDIO)-(parseFloat(document.getElementById("precio6").value)/1.13) > 0){
                 mostrarToast('Producto ESTA abajo del costo', 'advertencia');
                 guardarTabla6();
            } else  guardarTabla6();

        } else  guardarTabla6(); // Llama a la función para registrar al alumno


    } else {
        mostrarToast('Producto no existe en la base de datos', 'advertencia');
    }
});

document.getElementById('formVentas3').addEventListener('submit', function(event) {
    event.preventDefault(); // Evita el envío tradicional del formulario
    document.getElementById("btnGuardarPedido3").style.display = "flex";
    document.getElementById("btnCancelarPedido3").style.display = "flex";
    const productoCodigo = buscarProducto(document.getElementById("codigo7").value);
    if (productoCodigo) {
        // Si encuentra el producto por código
        if(empresa =="MMAG") {
            if(parseFloat(productoCodigo.COSTO_PROMEDIO)-(parseFloat(document.getElementById("precio7").value)/1.13) > 0){
                 mostrarToast('Producto ESTA abajo del costo', 'advertencia');
                  guardarTabla7();
            } else  guardarTabla7();

        } else  guardarTabla7(); // Llama a la función para registrar al alumno

    } else {
        mostrarToast('Producto no existe en la base de datos', 'advertencia');
    }
});
const btnEliminar = document.getElementById('btnEliminar');
btnEliminar.addEventListener('click', function () {
       deleteArticulo();

});

const buscarExistenciaBod = document.getElementById('buscarExistenciaBod');
buscarExistenciaBod.addEventListener('click', function () {
  if(document.getElementById("codigo4").value ==="")
  {
    mostrarToast("Ingrese código", 'advertencia')
    return;
  }
    cargarFormularioExist(document.getElementById("codigo4").value);
});
const buscarExistenciaBod6 = document.getElementById('buscarExistenciaBod6');
buscarExistenciaBod6.addEventListener('click', function () {
  if(document.getElementById("codigo6").value ==="")
  {
    mostrarToast("Ingrese código", 'advertencia')
    return;
  }
    cargarFormularioExist(document.getElementById("codigo6").value);
});
const buscarExistenciaBod7 = document.getElementById('buscarExistenciaBod7');
buscarExistenciaBod7.addEventListener('click', function () {
  if(document.getElementById("codigo7").value ==="")
  {
    mostrarToast("Ingrese código", 'advertencia')
    return;
  }
    cargarFormularioExist(document.getElementById("codigo7").value);
});

const lupa = document.getElementById('lupa');
lupa.addEventListener('click', function () {
       cargarFormulario3();

});

const cantPe = document.getElementById('cantidadPe');
cantPe.addEventListener('input', () => {
    let cantidad = parseFloat(document.getElementById("cantidadPe").value.trim()) || 0;
    let precio = parseFloat(document.getElementById("precioPe").value) || 0;
   document.getElementById("totalPe").value = Math.round(cantidad * precio * 1e6) / 1e6


});

const precioPe = document.getElementById('precioPe');
precioPe.addEventListener('input', () => {
    let cantidad = parseFloat(document.getElementById("cantidadPe").value.trim()) || 0;
    let precio = parseFloat(document.getElementById("precioPe").value) || 0;
   document.getElementById("totalPe").value = Math.round(cantidad * precio * 1e6) / 1e6


});




const buscar = document.getElementById('btnbuscar');
buscar.addEventListener('click', function () {
    const inputCodigo = document.getElementById("codigo2");
    //const inputDescripcion = document.getElementById("descripcion2");
    const inputItem = document.getElementById("item2");
    // PSS y FUNNY: busca el código en ARTICULO, ITEM (barra) y CODIGO_SAP; si hay varios, lista para elegir
    const busquedaAmplia = empresa === "PSS" || empresa === "FUNNY";
    if (busquedaAmplia && resolverCodigoPSS(inputCodigo.value) > 0) return;

    // Intentar buscar con el valor de `txtcodigo2`
    const productoCodigo = buscarProducto(inputCodigo.value);
    if (productoCodigo) {
        // Si encuentra el producto por código
        actualizarCampos(productoCodigo);
        return; // Salir de la función
    }
    // Si no lo encuentra por código, intenta con el valor de `txtitem2`
    // (PSS y FUNNY: solo si el código está vacío; si no, ITEM No. trae el producto anterior)
    const productoItem = (busquedaAmplia && inputCodigo.value.trim() !== "") ? null : buscarItems(inputItem.value);
    if (productoItem) {
        // Si encuentra el producto por ítem
        actualizarCampos(productoItem);
        return; // Salir de la función
    }

    // PSS y FUNNY: si escribió algo y no lo encontró, mostrar coincidencias por descripción
    if (busquedaAmplia && inputCodigo.value.trim() !== "") {
        abrirBuscarNombreInv(inputCodigo.value);
        return;
    }

    // Si no encuentra nada
    mostrarToast('Producto no encontrado', 'advertencia');
});

// PSS: botón para buscar directamente por nombre
document.getElementById('btnbuscarNombre').addEventListener('click', function () {
    abrirBuscarNombreInv(document.getElementById("codigo2").value);
});
document.getElementById('filtroNombreInv').addEventListener('input', filtrarNombreInv);

// Función para actualizar los campos del formulario
function actualizarCampos(producto) {
    document.getElementById("codigo2").value = producto.ARTICULO;
    document.getElementById("descripcion2").value = producto.DESCRIPCION;
    document.getElementById("item2").value = producto.ITEM;
    if (empresa === "PSS") {
        document.getElementById("unidadMedida2").value = producto.UNIDAD || "";
        cargarLotesSap(producto.ARTICULO);
    }
}



const buscar4 = document.getElementById('btnbuscar4');
buscar4.addEventListener('click', function () {
    const inputCodigo = document.getElementById("codigo4");
    //const inputDescripcion = document.getElementById("descripcion2");
    const inputItem = document.getElementById("item4");
    // Intentar buscar con el valor de `txtcodigo2`
    const productoCodigo = buscarProducto(inputCodigo.value);

    if (productoCodigo) {
        // Si encuentra el producto por código
        actualizarCampos4(productoCodigo);
        closeModal()
        return; // Salir de la función
    }
    // Si no lo encuentra por código, intenta con el valor de `txtitem2`
    const productoItem = buscarItems(inputItem.value);
    if (productoItem) {
        // Si encuentra el producto por ítem
        actualizarCampos4(productoItem);
        return; // Salir de la función
    }

    // Si no encuentra nada
    mostrarToast('Producto no encontrado', 'advertencia');
});

const buscar6 = document.getElementById('btnbuscar6');
buscar6.addEventListener('click', function () {
    const inputCodigo = document.getElementById("codigo6");
    //const inputDescripcion = document.getElementById("descripcion2");
    const inputItem = document.getElementById("item6");
    // Intentar buscar con el valor de `txtcodigo2`
    const productoCodigo = buscarProducto(inputCodigo.value);
    if (productoCodigo) {
        // Si encuentra el producto por código
        actualizarCampos6(productoCodigo);
        closeModal()
        return; // Salir de la función
    }
    // Si no lo encuentra por código, intenta con el valor de `txtitem2`
    const productoItem = buscarItems(inputItem.value);
    if (productoItem) {
        // Si encuentra el producto por ítem
        actualizarCampos6(productoItem);
        return; // Salir de la función
    }

    // Si no encuentra nada
    mostrarToast('Producto no encontrado', 'advertencia');
});

const buscar7 = document.getElementById('btnbuscar7');
buscar7.addEventListener('click', function () {
    const inputCodigo = document.getElementById("codigo7");
    //const inputDescripcion = document.getElementById("descripcion2");
    const inputItem = document.getElementById("item7");
    // Intentar buscar con el valor de `txtcodigo2`
    const productoCodigo = buscarProducto(inputCodigo.value);
    if (productoCodigo) {
        // Si encuentra el producto por código
        actualizarCampos7(productoCodigo);
        closeModal()
        return; // Salir de la función
    }
    // Si no lo encuentra por código, intenta con el valor de `txtitem2`
    const productoItem = buscarItems(inputItem.value);
    if (productoItem) {
        // Si encuentra el producto por ítem
        actualizarCampos7(productoItem);
        return; // Salir de la función
    }

    // Si no encuentra nada
    mostrarToast('Producto no encontrado', 'advertencia');
});

// Función para actualizar los campos del formulario
function actualizarCampos4(prod) {
    if (!prod) return;
    const productoCodigo =  buscarProductoPreacio(prod.ARTICULO);
    const tipoPrecio =  document.getElementById("tipoPrecio4").value;
    document.getElementById("codigo4").value = prod.ARTICULO || '';
    document.getElementById("descripcion4").value = prod.DESCRIPCION || '';
    document.getElementById("item4").value = prod.ITEM || '';

 if (empresa.trim()  ==="MMAG"  && productoCodigo) {
    document.getElementById("precio4").value = productoCodigo.PRECIO  || prod.PRECIO_MAYOREO || prod.PRECIO ||  0; } else
 {  
    document.getElementById("precio4").value =  prod.PRECIO_MAYOREO || prod.PRECIO ||  0;

   if (empresa.trim()  ==="FUNNY" && tipoPrecio ==="DETALLE")  {
        document.getElementById("precio4").value =   prod.PRECIO ||  0
    } 

 }

   // document.getElementById("cantidad4").value = 1
    document.getElementById("fardo4").value = prod.UNIDADES_FARDO ||  0;
    // Obtén los valores de los campos
let precio = parseFloat(document.getElementById("precio4").value) || 0;
let cantidad = parseFloat(document.getElementById("cantidad4").value) || 0;
// Calcula el total
let total = precio * cantidad;
formatear("precio4",precio)
if (empresa === "PSS") document.getElementById("descuento4").value = descuentoProducto("4");
recalcularTotal("4")
}
// Función para actualizar los campos del formulario
function actualizarCampos6(prod) {
      if (!prod) return;
      const tipoPrecio =  document.getElementById("tipoPrecio6").value;
    document.getElementById("codigo6").value = prod.ARTICULO || '';
    document.getElementById("descripcion6").value = prod.DESCRIPCION || '';
    document.getElementById("item6").value = prod.ITEM || '';
    document.getElementById("precio6").value = prod.PRECIO_MAYOREO || prod.PRECIO ||  0;;
   // document.getElementById("cantidad6").value = 1
    document.getElementById("fardo6").value = prod.UNIDADES_FARDO ||  0;

   if (empresa.trim()  ==="FUNNY" && tipoPrecio ==="DETALLE")  {
        document.getElementById("precio6").value =   prod.PRECIO ||  0
    } 

    // Obtén los valores de los campos
let precio = parseFloat(document.getElementById("precio6").value) || 0;
let cantidad = parseFloat(document.getElementById("cantidad6").value) || 0;
// Calcula el total
let total = precio * cantidad;
formatear("precio6",precio)
if (empresa === "PSS") document.getElementById("descuento6").value = descuentoProducto("6");
recalcularTotal("6")
}

function actualizarCampos7(prod) {
    if (!prod) return;
    const tipoPrecio =  document.getElementById("tipoPrecio7").value;
    document.getElementById("codigo7").value = prod.ARTICULO || '';
    document.getElementById("descripcion7").value = prod.DESCRIPCION || '';
    document.getElementById("item7").value = prod.ITEM || '';
    document.getElementById("precio7").value = prod.PRECIO_MAYOREO || prod.PRECIO ||  0;
   // document.getElementById("cantidad7").value = 1
    document.getElementById("fardo7").value = prod.UNIDADES_FARDO ||  0;
    if (empresa.trim()  ==="FUNNY" && tipoPrecio ==="DETALLE")  {
        document.getElementById("precio7").value =   prod.PRECIO ||  0
    } 
    // Obtén los valores de los campos
let precio = parseFloat(document.getElementById("precio7").value) || 0;
let cantidad = parseFloat(document.getElementById("cantidad7").value) || 0;
// Calcula el total
let total = precio * cantidad;
formatear("precio7",precio)
if (empresa === "PSS") document.getElementById("descuento7").value = descuentoProducto("7");
recalcularTotal("7")
}



function formatear(control,valor) {
  try {
    

    document.getElementById(control).value = valor.toLocaleString('en-US', {
        minimumFractionDigits: 2,  // Número mínimo de decimales
        maximumFractionDigits: 6   // Número máximo de decimales
    }).replace(/,/g, '');
} catch (error) {
 console.log(error.message())   ;
}
    
}
function formatoNumero(valor) {
     valor.toLocaleString('en-US', {
        minimumFractionDigits: 2,  // Número mínimo de decimales
        maximumFractionDigits: 6   // Número máximo de decimales
    })
}
function selccionarDato4(id) {

    // Si encuentras el registro, puedes hacer algo con él, por ejemplo, mostrarlo en un formulario
    const productoCodigo = buscarProducto(id);
    if (productoCodigo) {
        // Si encuentra el producto por código
        actualizarCampos4(productoCodigo);
        closeModal()
        return; // Salir de la función
    }
}

    


// Función para agregar los títulos a la tabla existente
function agregarTitulosTabla() {
    const tabla = document.getElementById("tablaDatos4"); // Selecciona la tabla existente

    // Crea una fila para los encabezados
    const filaEncabezado = document.createElement("tr");

    // Define los títulos de los encabezados
    const encabezados = ["ARTICULO", "DESCRIPCIÓN", "CANTIDAD","PRECIO", "TOTAL", "ACCION"];

    encabezados.forEach(titulo => {
        const th = document.createElement("th");
        th.textContent = titulo; // Asigna el texto del encabezado
        th.style.border = "1px solid #ddd";
        th.style.padding = "8px";
        th.style.textAlign = "center";
        th.style.backgroundColor = "#f4f4f4";
        th.style.fontWeight = "bold";
        filaEncabezado.appendChild(th);
    });

    // Agrega la fila de encabezados a la tabla
    tabla.appendChild(filaEncabezado);
}
function switchTab(event, tabId) {
   detenerTodosLosEscaneres();
   // Ocultar todas las pestañas
   const tabs = document.querySelectorAll('.tab-content');
   tabs.forEach(tab => tab.classList.remove('active-tab'));

   // Mostrar la pestaña seleccionada
   document.getElementById(tabId).classList.add('active-tab');

   // Cambiar el título según la pestaña seleccionada
   actualizarTituloPedido(tabId);


   // Marcar el botón activo
   const buttons = document.querySelectorAll('.tab-button');
   buttons.forEach(button => button.classList.remove('active'));
   event.currentTarget.classList.add('active');
   localStorage.setItem('ventana', tabId);
}

function eliminarFila(enlace) {
    const row = enlace.parentNode.parentNode; // Encuentra la fila del enlace
    pedidoTabla.splice(row.rowIndex-1, 1); // Elimina el elemento en el índice
    localStorage.removeItem("pedidoTabla");
    localStorage.setItem('pedidoTabla', JSON.stringify(pedidoTabla));
    recuperarTabla(pedidoTabla);
    actualizarBadgePedido('venta1', pedidoTabla.length);
}
function eliminarFila2(enlace) {
    const row = enlace.parentNode.parentNode; // Encuentra la fila del enlace
    pedidoTabla2.splice(row.rowIndex-1, 1); // Elimina el elemento en el índice
    localStorage.removeItem("pedidoTabla2");
    localStorage.setItem('pedidoTabla2', JSON.stringify(pedidoTabla2));
    recuperarTabla2(pedidoTabla2);
    actualizarBadgePedido('venta2', pedidoTabla2.length);
}
function eliminarFila3(enlace) {
    const row = enlace.parentNode.parentNode; // Encuentra la fila del enlace
    pedidoTabla3.splice(row.rowIndex-1, 1); // Elimina el elemento en el índice
    localStorage.removeItem("pedidoTabla3");
    localStorage.setItem('pedidoTabla3', JSON.stringify(pedidoTabla3));
    recuperarTabla3(pedidoTabla3);
    actualizarBadgePedido('venta3', pedidoTabla3.length);
}

document.getElementById("filtroInputCliente").addEventListener("input", function() {
    filtrarDatosClientes();
});
document.getElementById("filtroInputCot").addEventListener("input", function() {
    filtrarDatosCot();
});
document.getElementById("filtroInput").addEventListener("keydown", function(event) {
    if (event.key === "Enter") {
        filtrarDatos();
    }
});

document.getElementById("filtroInput5").addEventListener("keydown", function(event) {
    if (event.key === "Enter") {
        filtrarDatos5();
    }
});
// Listado de inventario capturado: Enter filtra igual que el botón
document.getElementById("filtroInput2").addEventListener("keydown", function(event) {
    if (event.key === "Enter") {
        event.preventDefault();
        filtrarDatos2();
    }
});

 function abrirModalContra() {
    document.getElementById("modalContra").style.display = "block";
    document.getElementById("claveInput").value = "";
    document.getElementById("nuevoPrecioInput").value = "";
    document.getElementById("paso1").style.display = "block";
    document.getElementById("paso2").style.display = "none";
  }

  function cerrarModal() {
    document.getElementById("modalContra").style.display = "none";
  }

  function validarClave() {
    const clave = document.getElementById("claveInput").value;
    if (clave === "L211081"  || clave === "ancw95"  || clave === "Y199415" || clave === "S12125056"  || clave === "SL748826" || clave === "987" ) {
      document.getElementById("paso1").style.display = "none";
      document.getElementById("paso2").style.display = "block";
    } else {
      mostrarToast("Contraseña incorrecta.", 'advertencia');
    }
  }

  function aplicarNuevoPrecio() {
    const nuevoPrecio = document.getElementById("nuevoPrecioInput").value;
      let tab =   localStorage.getItem("ventana") || "venta1" 
    if (!isNaN(nuevoPrecio) && nuevoPrecio !== "") {

 const modal = document.getElementById("formularioPedido");

const isVisible = modal.style.display !== "none" && modal.offsetParent !== null;
if (isVisible) {
          document.getElementById("precioPe").value = parseFloat(nuevoPrecio).toFixed(2) || 0;
          let precio = parseFloat(document.getElementById("precioPe").value) || 0;
          let cantidad = parseFloat(document.getElementById("cantidadPe").value) || 0;
            // Calcula el total
          let total = precio * cantidad;
          formatear("precioPe",precio)
          formatear("totalPe",total)

}else {
if (tab =="venta1") {
          document.getElementById("precio4").value = parseFloat(nuevoPrecio).toFixed(2) || 0;
          let precio = parseFloat(document.getElementById("precio4").value) || 0;
          let cantidad = parseFloat(document.getElementById("cantidad4").value) || 0;
            // Calcula el total
          let total = precio * cantidad;
          formatear("precio4",precio)
          formatear("total4",total)
     }
      if (tab =="venta2") {
          document.getElementById("precio6").value = parseFloat(nuevoPrecio).toFixed(2);
          let precio = parseFloat(document.getElementById("precio6").value) || 0;
          let cantidad = parseFloat(document.getElementById("cantidad6").value) || 0;
            // Calcula el total
          let total = precio * cantidad;
          formatear("precio6",precio)
          formatear("total6",total)
     }
      if (tab =="venta3") {
          document.getElementById("precio7").value = parseFloat(nuevoPrecio).toFixed(2);
          let precio = parseFloat(document.getElementById("precio7").value) || 0;
          let cantidad = parseFloat(document.getElementById("cantidad7").value) || 0;
            // Calcula el total
          let total = precio * cantidad;
          formatear("precio7",precio)
          formatear("total7",total)
     }
    }
      cerrarModal();
    } else {
      mostrarToast("Ingrese un precio válido.", 'advertencia');
    }
  }
window.actualizarCampos4 = actualizarCampos4;
window.actualizarCampos6 = actualizarCampos6;
window.actualizarCampos7 = actualizarCampos7;