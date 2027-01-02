const url = "https://api.evolutiontech-sv.com/ApiDatos/"
let empresa ="FUNNY";
let bd ="FUNNY";
let IMAGEN = null
let IMAGENEDIT = null
let user
let productos = [];
// Precarga productos desde el último fetch exitoso, para que la búsqueda/escaneo
// no falle con "no encontrado" mientras la petición fresca sigue en camino.
try {
    const productosCache = localStorage.getItem("productosCache");
    if (productosCache) {
        productos = JSON.parse(productosCache);
    }
} catch (e) {
    console.error("Error al leer caché de productos:", e);
}
// Para lecturas (no guardados): reintenta si no hay respuesta o el servidor da error 5xx.
// Leer dos veces no duplica nada; los guardados NO usan esto.
async function fetchReintentando(direccion, opciones, intentos = 3) {
    for (let i = 1; ; i++) {
        try {
            const resp = await fetch(direccion, opciones);
            if (resp.status >= 500 && i < intentos) throw new Error("HTTP " + resp.status);
            return resp;
        } catch (e) {
            if (i >= intentos) throw e;
            await new Promise(r => setTimeout(r, 2000 * i)); // 2 s, 4 s
        }
    }
}
let productosTablaPrec = [];
let inventarioTabla = [];
let inventarioDesactualizado = true; // el listado (2+ MB) se descarga solo al abrir Registros Inv.
let pedidoTabla = [];
let pedidoTabla2 = [];
let pedidoTabla3 = [];
let sucursalTabla = []; 
let categoriaTabla = [];
let clientesTabla = [];
let cotizacionesTabla =[];
let codCliente1,codCliente2,codCliente3
let ventaTotal=0;
let privilegios = [];

const session = JSON.parse(localStorage.getItem("session") || "{}");
async function exportarAExcel() {
    try {
        const response = await fetch("https://jsonblob.com/api/jsonBlob/1361429202645213184");
        const data = await response.json();

        if (!Array.isArray(data)) {
            mostrarToast("El JSON no es un arreglo.", 'advertencia');
            return;
        }
        // Crear hoja de Excel desde los datos
        const worksheet = XLSX.utils.json_to_sheet(data);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Pedido");

        // Descargar archivo
        XLSX.writeFile(workbook, "pedido.xlsx");
    } catch (error) {
        console.error("Error al exportar:", error);
        alert("Error al generar el Excel: " + error.message);
    }
}

const fetchEjecutar = async (funct) => {
    try {
        const response = await fetch(url+funct, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ bd,  empresa })
    });
        if (response.ok) {
            const data = await response.json();
            return data;
            
        } else {
            throw new Error(`Error en la petición. Código de estado:  ${response.status}`);
        }
    } catch (error) {
        //alert('No hay conexion con el servidor, verificar internet',error.mensaje)
        console.error('Error en la petición:', error.message);
        throw error;
    }

}; 

const fetchEjecutarSelect = async (funct) => {
    try {
        const response = await fetch(url+funct, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ bd,  empresa })
        });
        if (response.ok) {
            const data = await response.json();
            return data;

        } else {
            const textoError = await response.text().catch(() => '');
            throw new Error(`Error en la petición "${funct}". Código de estado: ${response.status}. Respuesta del servidor: ${textoError}`);
        }
    } catch (error) {
        //alert('No hay conexion con el servidor, verificar internet',error.mensaje)
        console.error('Error en la petición:', error.message);
        throw error;
    }
};

async function cargarCategorias() {
    try {
      
        const selectBranch = document.getElementById('categoria');
        const selectBranch2 = document.getElementById('categoriaEdit');
        if (!selectBranch) return;
         // Verificar si ya hay datos cargados
         if (selectBranch.children.length > 1) {
            console.log('Los Distritos ya están categoria.');
            return;
        }
        const dat = await fetchEjecutar("categoriasProd");
        if (dat && dat.length > 0) {
        categoriaTabla =dat;
        localStorage.setItem('categoriaTabla', JSON.stringify(categoriaTabla));
        }
        categoriaTabla.forEach(data => {
            const option = document.createElement('option');
            option.value = data.CLASIFICACION;
            option.textContent = data.DESCRIPCION;
            selectBranch.appendChild(option);      
        });

        categoriaTabla.forEach(data => {
            const option2 = document.createElement('option');
            option2.value = data.CLASIFICACION;
            option2.textContent = data.DESCRIPCION;
            selectBranch2.appendChild(option2);
            
        });
    } catch (error) {
        console.error('Error al cargar los categoria:', error.message);
        const selectBranch = document.getElementById('categoria');
        const option = document.createElement('option');
        option.value = "error";
        option.textContent = error.message;
        selectBranch.appendChild(option);
    }
};


async function cargarClientes() {
    try {
            
        const dat = await fetchDataClientes();
      
        if (dat && dat.length > 0) {
        clientesTabla =dat;
        localStorage.setItem('clientesTabla', JSON.stringify(clientesTabla));
        }
       
    } catch (error) {
        console.error('Error al cargar los clientes:', error.message);
        let guardados = [];
        try { guardados = JSON.parse(localStorage.getItem('clientesTabla') || "[]"); } catch (e) {}
        if (Array.isArray(guardados) && guardados.length > 0) {
            if (!clientesTabla.length) clientesTabla = guardados;
            mostrarToast("Sin conexión con el servidor: se usan los clientes guardados (" + guardados.length + ").", 'advertencia');
        } else {
            alert('Error al cargar clientes: ' + error.message);
        }
    }
};
async function cargarCotizaciones(fi,ff) {
    try {
        document.getElementById("filtroInputCot").value ="";
        spinnerCot.style.display = "block"; // Mostrar spinner   
        const dat = await fetchDataCotizaciones(fi,ff);
      
        if (dat && dat.length > 0) {
        cotizacionesTabla =dat;
        generarTablaDatos(cotizacionesTabla,"contenedorTablaCot","tablaDatosCot")
        localStorage.setItem('cotizacionesTabla', JSON.stringify(cotizacionesTabla));
        }
       
    } catch (error) {
        console.error('Error al cargar cotizaciones:', error.message);
    
    }
    spinnerCot.style.display = "none"; // Ocultar spinner
};

async function cargarSucursales() {
    try {
        const selectBranch = document.getElementById('sucursal');
        const selectBranch2 = document.getElementById('sucursal3');
        const selectBranch3 = document.getElementById('sucursal4');
        if (!selectBranch) return;
        //if (!selectBranch2) return;
         // Verificar si ya hay datos cargados
        

        const dat = await fetchEjecutarSelect("sucursales",);
        if (dat && dat.length > 0) {
        sucursalTabla =dat;
        localStorage.setItem('sucursalTabla', JSON.stringify(sucursalTabla));
        }
        sucursalTabla.forEach(data => {
            const option = document.createElement('option');
            option.value = data.BODEGA;
            option.textContent = data.NOMBRE;
            selectBranch.appendChild(option);     
            selectBranch.value =  localStorage.getItem("sucursal") || "01";
            
        });
        dat.forEach(data => {
            const option2 = document.createElement('option');
            option2.value = data.BODEGA;
            option2.textContent = data.NOMBRE;
            selectBranch2.appendChild(option2);     
          
            
         });

         dat.filter(data => data.TIPO === "VENTAS").forEach(data => {
            const option2 = document.createElement('option');
            option2.value = data.BODEGA;
            option2.textContent = data.NOMBRE;
            selectBranch3.appendChild(option2);
            //selectBranch3.value =  localStorage.getItem("sucursal") || "01";

         });


    } catch (error) {
        console.error('Error al cargar las sucursales:', error.message);
        alert('Error al cargar sucursales: ' + error.message);
    }
};


function reducirYConvertirImagen(archivo) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = function (event) {
            const img = new Image();
            img.onload = function () {
                const canvas = document.createElement('canvas');
                const maxDimension = 1024; // Tamaño máximo en px
                let width = img.width;
                let height = img.height;

                // Redimensionar la imagen si es demasiado grande
                if (width > height && width > maxDimension) {
                    height = Math.round((height *= maxDimension / width));
                    width = maxDimension;
                } else if (height > maxDimension) {
                    width = Math.round((width *= maxDimension / height));
                    height = maxDimension;
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                // Convertir el canvas a base64
                canvas.toBlob(
                    blob => {
                        const readerBlob = new FileReader();
                        readerBlob.onload = function (e) {
                            resolve(e.target.result);
                        };
                        readerBlob.onerror = reject;
                        readerBlob.readAsDataURL(blob);
                    },
                    'image/jpeg',
                    0.8 // Calidad (80%)
                );
            };
            img.src = event.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(archivo);
    });
}

// Uso: (estos inputs solo existen en menu.html; en otras páginas que cargan
// datos.js, como das.html o index.html, el elemento no existe)
const archivoInput = document.getElementById('archivo');
if (archivoInput) {
archivoInput.addEventListener('change', function (event) {
    const archivo = event.target.files[0];

    if (!archivo) return;

    reducirYConvertirImagen(archivo)
        .then(base64 => {
            IMAGEN = base64.replace(/^data:.+;base64,/, '');
            //console.log("Imagen redimensionada y convertida:", IMAGEN);
           // alert(IMAGEN);
        })
        .catch(error => {
            console.error("Error al redimensionar o convertir la imagen:", error);
        });
});
}

// Uso:
const archivoEditInput = document.getElementById('archivoEdit');
if (archivoEditInput) {
archivoEditInput.addEventListener('change', function (event) {
    const archivo = event.target.files[0];

    if (!archivo) return;

    reducirYConvertirImagen(archivo)
        .then(base64 => {
            IMAGENEDIT = base64.replace(/^data:.+;base64,/, '');
            //console.log("Imagen redimensionada y convertida:", IMAGEN);
           // alert(IMAGEN);
        })
        .catch(error => {
            console.error("Error al redimensionar o convertir la imagen:", error);
        });
});
}

function buscarProducto(codigo) {
    if (!codigo) return null;
    const cod = codigo.trim().toUpperCase();
    return productos.find(producto => producto.ARTICULO?.trim().toUpperCase() === cod);
}

// PSS: todos los productos cuyo ARTICULO, ITEM (barra) o CODIGO_SAP sea exactamente el código
function buscarCoincidenciasPSS(codigo) {
    const cod = (codigo || "").trim().toUpperCase();
    if (!cod) return [];
    const igual = v => String(v ?? "").trim().toUpperCase() === cod;
    return productos.filter(p => igual(p.ARTICULO) || igual(p.ITEM) || igual(p.CODIGO_SAP));
}

// PSS: con 1 coincidencia llena el formulario; con varias muestra la lista para elegir.
// Devuelve la cantidad de coincidencias.
function resolverCodigoPSS(codigo) {
    const coincidencias = buscarCoincidenciasPSS(codigo);
    if (coincidencias.length === 1) {
        actualizarCampos(coincidencias[0]);
    } else if (coincidencias.length > 1) {
        mostrarListaInv(coincidencias, `Varios productos con el código ${codigo.trim()}`);
    }
    return coincidencias.length;
}

// Muestra una lista fija de productos para seleccionar (sin el filtro por nombre)
function mostrarListaInv(resultados, titulo) {
    document.getElementById("formularioNombreInv").style.display = "flex";
    document.getElementById("tituloNombreInv").textContent = titulo;
    document.getElementById("filtroNombreInv").style.display = "none";
    pintarListaInv(resultados);
}

// PSS: abre el listado de productos por nombre en Captura de inventario
function abrirBuscarNombreInv(texto) {
    document.getElementById("formularioNombreInv").style.display = "flex";
    document.getElementById("tituloNombreInv").textContent = "Buscar producto por nombre";
    const input = document.getElementById("filtroNombreInv");
    input.style.display = "";
    input.value = (texto || "").trim();
    filtrarNombreInv();
    input.focus();
}

// Coincide si todas las palabras escritas aparecen en el nombre (o en artículo/ítem/código SAP)
function filtrarNombreInv() {
    const palabras = document.getElementById("filtroNombreInv").value
        .trim().toUpperCase().split(/\s+/).filter(Boolean);
    if (palabras.length === 0) {
        document.getElementById("tablaNombreInv").innerHTML = "";
        return;
    }

    const resultados = productos.filter(p => {
        const texto = [p.DESCRIPCION, p.ARTICULO, p.ITEM, p.CODIGO_SAP]
            .map(v => String(v ?? "")).join(" ").toUpperCase();
        return palabras.every(w => texto.includes(w));
    }).slice(0, 100);

    pintarListaInv(resultados);
}

function pintarListaInv(resultados) {
    const tabla = document.getElementById("tablaNombreInv");
    tabla.innerHTML = "";
    const encabezado = tabla.insertRow();
    ["Artículo", "Descripción", "Unidad", "Clasificación"].forEach(t => {
        const th = document.createElement("th");
        th.textContent = t;
        encabezado.appendChild(th);
    });

    if (resultados.length === 0) {
        const celda = tabla.insertRow().insertCell();
        celda.colSpan = 4;
        celda.textContent = "Sin coincidencias";
        return;
    }

    resultados.forEach(p => {
        const fila = tabla.insertRow();
        fila.style.cursor = "pointer";
        [p.ARTICULO, p.DESCRIPCION, p.UNIDAD, p.CLASIFICACION ?? p.CATEGORIA].forEach(v => {
            fila.insertCell().textContent = v ?? "";
        });
        fila.addEventListener("click", () => {
            actualizarCampos(p);
            closeModal();
        });
    });
}

function buscarProductoPreacio(codigo) {
    if (!codigo) return null;
    const cod = codigo.trim().toUpperCase();
    return productosTablaPrec.find(producto => producto.ARTICULO?.trim().toUpperCase() === cod);
}

function buscarItems(codigo) {
 // 1. Validación de seguridad: Si no hay codigo, retorna null inmediatamente
    if (!codigo) return null;

    // 2. Uso de Optional Chaining (?.) para proteger la propiedad del producto
    const cod = codigo.trim().toUpperCase();
    return productos.find(producto =>
        producto.ITEM?.trim().toUpperCase() === cod
    );
}

async function  ActualizaCortes(){
    let dat =[];
    try {
        const bodega = document.getElementById("sucursal4").value;
        const ff = document.getElementById("ff").value;
      
        if (!ff) {
            mostrarToast("Seleccione fecha!", 'advertencia');
        return
        }
        // Llama al endpoint con las fechas como parámetros
        const response = await fetch(url + "cierreSelect", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                empresa,bodega,ff
            })
        });

        if (!response.ok) throw new Error('Error al obtener los datos.');
        const data = await response.json();
        dat =data;
        if (data && data.length > 0) {
       
        }
    } catch (error) {
        console.error('Error al obtener los datos:', error);
    }

    const contenedor = document.getElementById("contenedorCierre");
    contenedor.innerHTML = ""; // Limpiar antes de agregar nuevos datos
ventaTotal=0;
    Object.entries(dat[0]).forEach(([key, value]) => {
        if (key !== 'CONTADO_EXTRA') {  // Verificar si la clave no es 'CONTADO_EXTRA'
        const card = document.createElement("div");
        card.style.cssText = "border: 1px solid #ccc; padding: 10px; border-radius: 5px; width: 120px; text-align: center;";
        card.innerHTML = `<strong>${key}:</strong> <br> $${value.toLocaleString('es-SV', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        ventaTotal=ventaTotal+value;
        contenedor.appendChild(card);
        }
    });
}

async function  descargarPdfCot(cot){
  if (empresa ==="MMAG" && session.vend ==="16") {
  return
}


    spinnerCot.style.display = "block"; // Mostrar spinner  
    try {
            // Llama al endpoint con las fechas como parámetros
            const response = await fetch("/api/ApiDatos/reporteCrystalCoti", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    bd,empresa,cot
                })
            });

        if (!response.ok)  throw new Error(`Error al obtener los datos: ${response.statusText}`);
        
        const contentType = response.headers.get('Content-Type');
        if (contentType && contentType.includes('application/pdf')) {
            const contentType = response.headers.get('Content-Type');

            if (contentType && contentType.includes('application/pdf')) {
                const pdfBlob = await response.blob();
        
                if (pdfBlob.size === 0) {
                    throw new Error('El archivo PDF recibido está vacío.');
                }
                        const pdfUrl = URL.createObjectURL(pdfBlob);
                        const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
                        const isAndroid = /Android/i.test(navigator.userAgent);
                        const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
                        const isMobile = isIOS || isAndroid || window.innerWidth < 1024 || isSafari;

                        if (!isMobile) {
                            window.open(pdfUrl, "_blank"); // Solo abre en nueva pestaña si es escritorio
                        } else {
                            setTimeout(() => {
                                const link = document.createElement("a");
                                link.href = pdfUrl;
                                link.download = "Cotizacion-" + cot + ".pdf";
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                            }, 0); // Descarga automática en iOS y Android
                        }
                        
            } else {
                throw new Error(`Se recibió un contenido inesperado: ${contentType}`);
            }
        } else {
            // Si no es un PDF, intenta procesar la respuesta como JSON (o lo que sea apropiado)
            const data = await response.json();
          
            // if (data && data.length > 0) {
            //     button.disabled = false;
            // }
        }
    } catch (error) {
        console.error('Error al obtener los datos:', error);
        //button.disabled = false;
        alert(error);
    }
    spinnerCot.style.display = "none"; // Ocultar spinner

}
async function  descargarPdfCotTicket(cot){
    spinnerCot.style.display = "block"; // Mostrar spinner  
    try {
            // Llama al endpoint con las fechas como parámetros
            const response = await fetch("/api/ApiDatos/reporteCrystalCotiTicket", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    bd,empresa,cot
                })
            });
        if (!response.ok)  throw new Error(`Error al obtener los datos: ${response.statusText}`);
        
        const contentType = response.headers.get('Content-Type');
        if (contentType && contentType.includes('application/pdf')) {
            const contentType = response.headers.get('Content-Type');

            if (contentType && contentType.includes('application/pdf')) {
                const pdfBlob = await response.blob();
        
                if (pdfBlob.size === 0) {
                    throw new Error('El archivo PDF recibido está vacío.');
                }
                        const pdfUrl = URL.createObjectURL(pdfBlob);
                        const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
                        const isAndroid = /Android/i.test(navigator.userAgent);
                        const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
                        const isMobile = isIOS || isAndroid || window.innerWidth < 1024 || isSafari;

                        if (!isMobile) {
                            window.open(pdfUrl, "_blank"); // Solo abre en nueva pestaña si es escritorio
                        } else {

                            if (empresa ==="MMAG") {
                                        setTimeout(() => {
                                const link = document.createElement("a");
                                link.href = pdfUrl;
                                link.download = "Cotizacion-" + cot + ".pdf";
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                            }, 0); // Descarga automática en iOS y Android
                            } else {
                                setTimeout(() => {
                                const link = document.createElement("a");
                                link.href = pdfUrl;
                                link.download = "Cotizacion-" + cot + ".pdf";
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                            }, 0); // Descarga automática en iOS y Android
                            }
                            
                        }
                        
            } else {
                throw new Error(`Se recibió un contenido inesperado: ${contentType}`);
            }
        } else {
            // Si no es un PDF, intenta procesar la respuesta como JSON (o lo que sea apropiado)
            const data = await response.json();
          
            // if (data && data.length > 0) {
            //     button.disabled = false;
            // }
        }
    } catch (error) {
        console.error('Error al obtener los datos:', error);
        //button.disabled = false;
        alert(error);
    }
    spinnerCot.style.display = "none"; // Ocultar spinner

}
async function  hacerCierre(button){
    if (ventaTotal==0) {
        mostrarToast("No se puede hacer cierre con valor cero!", 'advertencia');
    return
    }
    let confirmacion = await confirmarAccion("¿Estás seguro de que deseas HACER CIERRE?");

    if (!confirmacion) {
        return; // Sale de la función si el usuario cancela
    }


    button.disabled = true;

    try {
        const bodega = document.getElementById("sucursal4").value;
        const ff = document.getElementById("ff").value;
        if (!ff) {
            mostrarToast("Seleccione fecha!", 'advertencia');
        return
        }
    
        spinner.style.display = "block"; // Mostrar spinner
            // Llama al endpoint con las fechas como parámetros
            const response = await fetch("/api/ApiDatos/reporteCrystal", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    empresa,bodega,ff,usuario:session.user
                })
            });

        if (!response.ok)  throw new Error(`Error al obtener los datos: ${response.statusText}`);
        
        const contentType = response.headers.get('Content-Type');
        if (contentType && contentType.includes('application/pdf')) {
            const contentType = response.headers.get('Content-Type');

            if (contentType && contentType.includes('application/pdf')) {
                const pdfBlob = await response.blob();
        
                if (pdfBlob.size === 0) {
                    throw new Error('El archivo PDF recibido está vacío.');
                }
                        const pdfUrl = URL.createObjectURL(pdfBlob);
                
                            
                const link = document.createElement("a");
                link.href = pdfUrl;
                link.target = "_blank"; // Abrir en nueva ventana
                link.download = "Reporte_CorteCaja.pdf"; // Nombre del archivo
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            } else {
                throw new Error(`Se recibió un contenido inesperado: ${contentType}`);
            }
            
            button.disabled = false;
            ventaTotal=0;
        } else {
            // Si no es un PDF, intenta procesar la respuesta como JSON (o lo que sea apropiado)
            const data = await response.json();
          
            if (data && data.length > 0) {
                button.disabled = false;
            }
        }
    } catch (error) {
        console.error('Error al obtener los datos:', error);
        button.disabled = false;
        alert(error);
    }

    spinner.style.display = "none"; // Ocultar spinner

    const contenedor = document.getElementById("contenedorCierre");
    contenedor.innerHTML = ""; // Limpiar antes de agregar nuevos datos

    
}
// Guardar sucursal (creación o edición)
async function  saveArticulo(event) {

    //event.preventDefault(); // Evitar recarga de la página
    const articulo = document.getElementById("codigo").value;
    const descripcion = document.getElementById("descripcion").value;
    const clasi1 = document.getElementById("categoria").value.charAt(0) || null;;
    const clasi2 = document.getElementById("categoria").value;
    const bulto = document.getElementById("cantidad").value;
    const precio = document.getElementById("precio").value;
    const precioUnit = 0;//parseFloat(document.getElementById("precioUnit").value) || 0;
    const precioNomal = document.getElementById("precioNomal").value;
    const session = JSON.parse(localStorage.getItem("session") || "{}");
    const itemInsert = document.getElementById("item").value ;
    const fardo =parseFloat(document.getElementById("piezaFardo").value) || 0;
    const minimo =parseFloat(document.getElementById("piezaMinimo").value) || 0;

    const productoEncontrado = buscarProducto(articulo);

    if (productoEncontrado) {
        // Si el producto existe, detén el escáner y muestra un mensaje
        mostrarToast(`Producto encontrado: ${productoEncontrado.ARTICULO} - ${productoEncontrado.DESCRIPCION}`, 'advertencia');
          // Limpiar el formulario
          document.getElementById('formRegistrar').reset();  // 'miFormulario' es el ID del formulario
          document.getElementById('btn-quitar').style.display = 'none';  // Ocultar el botón
          IMAGEN=null;
        return; // Sale de la función para que no continúe
    } 


      const productoEncontradoItems = buscarItems(articulo);

    if (productoEncontradoItems) {
        // Si el producto existe, detén el escáner y muestra un mensaje
        mostrarToast(`Producto encontrado en items: ${productoEncontradoItems.ARTICULO} - ${productoEncontradoItems.DESCRIPCION}`, 'advertencia');
          // Limpiar el formulario
          document.getElementById('formRegistrar').reset();  // 'miFormulario' es el ID del formulario
          document.getElementById('btn-quitar').style.display = 'none';  // Ocultar el botón
          IMAGEN=null;
        return; // Sale de la función para que no continúe
    }

    // Se valida antes de crear el producto, para no dejarlo creado sin sus baterías
    const baterias = leerBaterias("incluyeBaterias", "bateriasFilas");
    if (baterias === null) return;

   // const usuario = "sa";
   
        // Envía los datos al backend mediante fetch
        fetch(url+"articulo", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                accion:"INSERT",  articulo,  descripcion,  clasi1,  clasi2,  bulto,  precio,  precioUnit,  fotografia:IMAGEN,  usuario:session.user,precioNomal,itemInsert,fardo,bd,empresa,minimo })
    }) 
        .then(response => {
            // Verificar si la respuesta es exitosa
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return response.text();  // Leer la respuesta como texto
        })
        .then(async text => {
            console.log('Raw response:', text);  // Verifica lo que devuelve el servidor
            try {
                // Intentar convertir el texto a JSON
                const result = JSON.parse(text);
                console.log(result);  // Ver el contenido del objeto JSON
                if (result.success) {
                    // Las baterías van después porque cuelgan del código del producto recién creado
                    if (baterias.length) {
                        try {
                            await guardarComponentes(result.data[0].ARTICULO, baterias);
                        } catch (error) {
                            console.error("Error al guardar baterías:", error.message);
                            alert('El producto se creó, pero las baterías no se guardaron: ' + error.message +
                                  '\nAgréguelas editando el producto.');
                        }
                    }
                    //alert('Producto registrado con éxito');
                    alert('Producto registrado con éxito codigo: ' + result.data[0].ARTICULO);
                    // Limpiar el formulario
                    document.getElementById('interno').checked =false;
                    document.getElementById('codigo').required = true; // Activa el atributo 'required'
                    document.getElementById('codigo').disabled = false; // Habilita el campo nuevamente
                    document.getElementById('start-scan').disabled = false;
                    document.getElementById('stop-scan').disabled = false;

                     // Limpiar el formulario
                    document.getElementById('formRegistrar').reset();  // 'miFormulario' es el ID del formulario
                    document.getElementById('btn-quitar').style.display = 'none';  // Ocultar el botón
                    IMAGEN=null;
                        // Regresar al principio de la página
                        window.scrollTo(0, 0);
                        fetchData();
                } else {
                    const errorMessage = result.data[0].ErrorMessage;
                    if (errorMessage.includes("Violation of PRIMARY KEY")) {
                      console.log("El mensaje contiene 'Violation of PRIMARY KEY'.");
                      mostrarToast('Producto ya existe!!!', 'advertencia');
                      // Limpiar el formulario
                     document.getElementById('formRegistrar').reset();  // 'miFormulario' es el ID del formulario
                     document.getElementById('btn-quitar').style.display = 'none';  // Ocultar el botón
                     IMAGEN=null;
                         // Regresar al principio de la página
                         window.scrollTo(0, 0);
                         
                    } else {
                        console.error('Error:', text);
                    alert('Hubo un error al registrar al PRODUCTO: ' + text);
                    }
                    
                  
                }
            } catch (e) {
                console.error('Error al procesar la respuesta JSON:', e);
                alert('Hubo un error al procesar la respuesta del servidor',e);
            }
        })
        .catch(error => {
            console.error('Error al procesar la solicitud:', error);
            alert('Hubo un error al procesar la solicitud');
        });
};
 

// Evita registros duplicados: bloquea Guardar hasta que el servidor responda
let guardandoInventario = false;
function bloquearGuardarInventario(bloquear) {
    guardandoInventario = bloquear;
    const boton = document.querySelector('#formInventario input[type="submit"]');
    boton.disabled = bloquear;
    boton.value = bloquear ? "Guardando..." : "Guardar";
    // Mientras guarda, nada del formulario se puede cambiar: lo que se envía es lo que se ve
    document.querySelectorAll('#formInventario input:not([type="submit"]), #formInventario textarea, #formInventario select, #formInventario button')
        .forEach(el => {
            if (bloquear) {
                if (el.dataset.bloqueoPrevio === undefined) {
                    el.dataset.bloqueoPrevio = (el.tagName === "SELECT" || el.tagName === "BUTTON") ? (el.disabled ? "1" : "0") : (el.readOnly ? "1" : "0");
                }
                if (el.tagName === "SELECT" || el.tagName === "BUTTON") el.disabled = true; else el.readOnly = true;
            } else if (el.dataset.bloqueoPrevio !== undefined) {
                const previo = el.dataset.bloqueoPrevio === "1";
                if (el.tagName === "SELECT" || el.tagName === "BUTTON") el.disabled = previo; else el.readOnly = previo;
                delete el.dataset.bloqueoPrevio;
            }
        });
}

// Envíos de inventario de los últimos 2 minutos en este celular (para avisar de posibles repetidos)
const VENTANA_REPETIDO_MS = 120000;
function leerEnviosInv() {
    try {
        const lista = JSON.parse(localStorage.getItem("enviosInvRecientes") || "[]");
        return lista.filter(e => Date.now() - e.t < VENTANA_REPETIDO_MS);
    } catch (e) { return []; }
}
function claveEnvioInv(articulo, cantidad, ubicacion, sucursal) {
    return [String(articulo).trim().toUpperCase(), Number(cantidad), String(ubicacion).trim().toUpperCase(), String(sucursal)].join("|");
}
function buscarEnvioRecienteInv(articulo, cantidad, ubicacion, sucursal) {
    const clave = claveEnvioInv(articulo, cantidad, ubicacion, sucursal);
    return leerEnviosInv().reverse().find(e => e.k === clave) || null;
}
function registrarEnvioInv(articulo, cantidad, ubicacion, sucursal) {
    const lista = leerEnviosInv();
    lista.push({ k: claveEnvioInv(articulo, cantidad, ubicacion, sucursal), t: Date.now() });
    localStorage.setItem("enviosInvRecientes", JSON.stringify(lista.slice(-50)));
}

// "Mis últimos registros": lo enviado desde este celular por el usuario, con su estado
const MAX_MIS_REGISTROS = 10;
function claveMisRegistrosInv() {
    const s = JSON.parse(localStorage.getItem("session") || "{}");
    return "misRegistrosInv_" + empresa + "_" + (s.user || "");
}
function leerMisRegistrosInv() {
    try { return JSON.parse(localStorage.getItem(claveMisRegistrosInv()) || "[]"); } catch (e) { return []; }
}
// Pendiente = sin respuesta (o "enviando" de hace más de 2 min: se cerró la app a mitad)
function esPendienteInv(r) {
    return r.estado === "sin_respuesta" || (r.estado === "enviando" && Date.now() - r.t > 120000);
}
function guardarMisRegistrosInv(lista) {
    // Los pendientes nunca se descartan; del resto se guardan los últimos 10
    let otros = 0;
    const conservar = lista.filter(r => esPendienteInv(r) || r.estado === "enviando" || ++otros <= MAX_MIS_REGISTROS);
    localStorage.setItem(claveMisRegistrosInv(), JSON.stringify(conservar));
    pintarMisRegistrosInv();
}
function agregarMiRegistroInv(datos) {
    const idLocal = Date.now() + "-" + Math.random().toString(36).slice(2, 7);
    const lista = leerMisRegistrosInv();
    lista.unshift({ idLocal, t: Date.now(), estado: "enviando", id: null, ...datos });
    guardarMisRegistrosInv(lista);
    return idLocal;
}
function marcarMiRegistroInv(idLocal, estado, id) {
    const lista = leerMisRegistrosInv();
    const r = lista.find(x => x.idLocal === idLocal);
    if (!r) return;
    r.estado = estado;
    if (estado === "enviando") r.t = Date.now(); // reintento: cuenta desde ahora
    if (id !== undefined && id !== null) r.id = id;
    guardarMisRegistrosInv(lista);
}
function quitarMiRegistroInv(idLocal) {
    guardarMisRegistrosInv(leerMisRegistrosInv().filter(x => x.idLocal !== idLocal));
}
function pintarMisRegistrosInv() {
    const cont = document.getElementById("misRegistrosInv");
    if (!cont) return;
    const lista = leerMisRegistrosInv();
    if (!lista.length) { cont.style.display = "none"; return; }
    cont.style.display = "block";
    const esc = v => String(v ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const estados = {
        ok: r => `<span class="mr-ok">✓ ID ${esc(r.id ?? "")}</span>`,
        enviando: () => `<span class="mr-env">Enviando…</span>`,
        sin_respuesta: r => `<span class="mr-dud" title="Puede que sí se haya guardado: revise en Registros Inv.">⚠ Sin respuesta</span>` +
            `<div class="mr-acciones">` +
            (obtenerEnvioInv(r) ? `<button type="button" class="mr-reintentar" data-id="${esc(r.idLocal)}" title="Enviar solo este registro">↻ Enviar</button>` : "") +
            `<button type="button" class="mr-quitar" data-id="${esc(r.idLocal)}" title="Quitar de la lista (ya se guardó o no se necesita)">✕</button></div>`,
        error: () => `<span class="mr-err">✗ Error</span>`
    };
    const pendientes = lista.filter(r => esPendienteInv(r) && obtenerEnvioInv(r)).length;
    const filas = lista.map(r => {
        const h = new Date(r.t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
        return `<tr${esPendienteInv(r) ? ' class="mr-fila-pend"' : ""}><td>${h}</td><td><b>${esc(r.articulo)}</b><br><small>${esc(r.descripcion)}</small></td>` +
               `<td class="mr-cant">${esc(r.cantidad)}</td><td><small>${esc(r.ubicacion)}</small></td>` +
               `<td>${(estados[esPendienteInv(r) ? "sin_respuesta" : r.estado] || estados.error)(r)}</td></tr>`;
    }).join("");
    cont.innerHTML = `<h3>Mis últimos registros</h3>` +
        (pendientes ? `<div class="mr-aviso">⚠ ${pendientes} ${pendientes === 1 ? "registro sin confirmar" : "registros sin confirmar"} ` +
                      `<button type="button" class="mr-reintentar-todos">↻ Reintentar todos (${pendientes})</button></div>` : "") +
        `<div class="mr-scroll"><table><tr><th>Hora</th><th>Artículo</th><th>Cant</th><th>Ubicación</th><th>Estado</th></tr>${filas}</table></div>`;
}

// Datos para reenviar. Los registros anteriores a la versión 20261227g no guardaban el envío completo:
// se arma con lo que hay (artículo, cantidad, ubicación, bodega) y lo demás como se guarda normalmente
// (usuario de la sesión, unidades por caja 1, sin lote ni vencimiento, precio 0, ITEM de la lista de productos).
function obtenerEnvioInv(r) {
    if (r.envio) return r.envio;
    if (!r.articulo || r.cantidad === undefined || r.cantidad === "" || !r.bodega) return null;
    const s = JSON.parse(localStorage.getItem("session") || "{}");
    if (!s.user) return null;
    const p = (typeof buscarProducto === "function" && typeof productos !== "undefined") ? buscarProducto(r.articulo) : null;
    return { accion: "INSERT", articulo: r.articulo, cantidad: r.cantidad, usuario: s.user, ubicacion: r.ubicacion || "",
             factor: "1", descripcion: r.descripcion || (p ? p.DESCRIPCION : ""), item: p ? (p.ITEM || "") : "",
             bodega: r.bodega, bd, empresa, lote: "", vence: "", precio: 0 };
}

// Reenvía un registro pendiente (mismos datos que el envío original). Devuelve "ok", "error" o "sin_respuesta".
let reintentandoInv = false;
async function enviarPendienteInv(r) {
    marcarMiRegistroInv(r.idLocal, "enviando");
    try {
        const resp = await fetch(url + "inventario", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(obtenerEnvioInv(r))
        });
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        const result = await resp.json();
        if (result.success) {
            const fila0 = Array.isArray(result.data) && result.data[0] ? result.data[0] : {};
            marcarMiRegistroInv(r.idLocal, "ok", fila0.ID ?? Object.values(fila0)[0] ?? null);
            registrarEnvioInv(r.articulo, r.cantidad, r.ubicacion, r.bodega);
            inventarioDesactualizado = true;
            return "ok";
        }
        marcarMiRegistroInv(r.idLocal, "error");
        console.error("Rechazado al reintentar:", result.data);
        return "error";
    } catch (error) {
        marcarMiRegistroInv(r.idLocal, "sin_respuesta");
        return "sin_respuesta";
    }
}
const AVISO_REPETIDO_REINTENTO = "Si el primer intento sí se guardó, quedará repetido. Si tiene duda, revise antes en Registros Inv.";
async function reintentarMiRegistroInv(idLocal) {
    if (reintentandoInv) return;
    const r = leerMisRegistrosInv().find(x => x.idLocal === idLocal);
    if (!r || !obtenerEnvioInv(r)) return;
    if (!confirm("Enviar: " + r.cantidad + " de " + r.articulo + " en \"" + r.ubicacion + "\".\n\n" + AVISO_REPETIDO_REINTENTO + "\n\n¿Enviar este registro?")) return;
    reintentandoInv = true;
    try {
        const res = await enviarPendienteInv(r);
        if (res === "ok") mostrarToast("Guardado: " + r.cantidad + " de " + r.articulo, "info");
        else if (res === "error") alert("El servidor rechazó el registro de " + r.articulo + ".");
        else mostrarToast("Sigue sin respuesta del servidor. Revise la señal e intente de nuevo.", "advertencia");
    } finally { reintentandoInv = false; }
}
async function reintentarTodosInv() {
    if (reintentandoInv) return;
    const pendientes = leerMisRegistrosInv().filter(r => esPendienteInv(r) && obtenerEnvioInv(r));
    if (!pendientes.length) return;
    if (!confirm("Reintentar " + pendientes.length + " registro(s) sin confirmar.\n\n" + AVISO_REPETIDO_REINTENTO + "\n\n¿Reintentar todos?")) return;
    reintentandoInv = true;
    const cuenta = { ok: 0, error: 0, sin_respuesta: 0 };
    try {
        for (const r of pendientes) {
            const res = await enviarPendienteInv(r);
            cuenta[res]++;
            if (res === "sin_respuesta") { cuenta.sin_respuesta += pendientes.length - (cuenta.ok + cuenta.error + cuenta.sin_respuesta); break; } // sin señal: no seguir
        }
    } finally { reintentandoInv = false; }
    const partes = [];
    if (cuenta.ok) partes.push(cuenta.ok + " guardado(s)");
    if (cuenta.error) partes.push(cuenta.error + " rechazado(s)");
    if (cuenta.sin_respuesta) partes.push(cuenta.sin_respuesta + " siguen sin respuesta");
    mostrarToast(partes.join(", "), cuenta.sin_respuesta || cuenta.error ? "advertencia" : "info");
}
document.addEventListener("click", e => {
    if (!e.target.closest) return;
    const uno = e.target.closest(".mr-reintentar");
    if (uno) return reintentarMiRegistroInv(uno.dataset.id);
    if (e.target.closest(".mr-reintentar-todos")) return reintentarTodosInv();
    const quitar = e.target.closest(".mr-quitar");
    if (quitar && confirm("¿Quitar este registro de la lista?\n\nHágalo solo si ya revisó que sí se guardó o si no lo necesita.")) quitarMiRegistroInv(quitar.dataset.id);
});

async function  saveInventario(event) {
    if (guardandoInventario) return; // ya hay un guardado en curso: ignorar toques repetidos
    // PSS y FUNNY: el código debe existir como ARTICULO (evita barras pegadas por doble escaneo o texto de más)
    if ((empresa === "PSS" || empresa === "FUNNY") && !buscarProducto(document.getElementById("codigo2").value)) {
        bloquearGuardarInventario(true);
        try {
            await fetchData(); // por si el artículo es nuevo y la lista en memoria está vieja
        } finally {
            bloquearGuardarInventario(false);
        }
        if (!buscarProducto(document.getElementById("codigo2").value)) {
            mostrarToast("No se guardó: el código no existe en artículos. Use Buscar o escanee de nuevo.", 'advertencia');
            return;
        }
    }
    const session = JSON.parse(localStorage.getItem("session") || "{}");
    //event.preventDefault(); // Evitar recarga de la página
    const articulo = document.getElementById("codigo2").value;
    const cantidad = document.getElementById("cantidad2").value;
    const ubicacion = document.getElementById("ubicacion").value;
    const factor = empresa === "PSS" ? "1" : document.getElementById("unidadCon").value;
    const item = document.getElementById("item2").value;
    const sucursal = document.getElementById("sucursal").value;
    const precio = document.getElementById("precioPublico").value || 0;
    const lote = empresa === "PSS"
        ? (document.getElementById("loteSap").value || "ND")
        : document.getElementById("lote").value;
    const month = document.getElementById("month").value||"";
    const year = document.getElementById("year").value||"";
    let vence="";
    if (month !=="" && year !=="") { vence ="01/" + month + "/" + year; }
    

    localStorage.setItem("ubicacion", ubicacion);
    localStorage.setItem("sucursal", sucursal);
    const descripcion = document.getElementById("descripcion2").value;
    
    // Verificar si es nulo o está vacío
if (!descripcion || descripcion.trim() === "") {
    mostrarToast("Por favor, cree producto, antes de guardar inventario", 'advertencia');
    return; // Salir de la función o evitar continuar
  }
    // Posible repetido: mismo artículo, cantidad, ubicación y bodega enviado hace menos de 2 minutos
    const previo = buscarEnvioRecienteInv(articulo, cantidad, ubicacion, sucursal);
    if (previo) {
        const seg = Math.round((Date.now() - previo.t) / 1000);
        const hace = seg < 60 ? seg + " segundos" : Math.floor(seg / 60) + " min " + (seg % 60) + " s";
        if (!confirm("Posible repetido: ya registraste " + cantidad + " de " + articulo +
                     " en \"" + ubicacion + "\" hace " + hace + ".\n\n¿Guardar otra vez?")) {
            return;
        }
    }
    registrarEnvioInv(articulo, cantidad, ubicacion, sucursal); // al enviar, aunque no llegue la respuesta
    const idLocal = agregarMiRegistroInv({ articulo, descripcion, cantidad, ubicacion, bodega: sucursal,
        envio: { accion: "INSERT", articulo, cantidad, usuario: session.user, ubicacion, factor, descripcion, item, bodega: sucursal, bd, empresa, lote, vence, precio } });

        bloquearGuardarInventario(true);
        // Envía los datos al backend mediante fetch
        fetch(url+"inventario", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                accion:"INSERT",  articulo,  cantidad, usuario:session.user,ubicacion,factor,descripcion,item,bodega:sucursal,bd,empresa, lote, vence,precio })
    }) 
        .then(response => {
            // Verificar si la respuesta es exitosa
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return response.text();  // Leer la respuesta como texto
        })
        .then(text => {
            console.log('Raw response:', text);  // Verifica lo que devuelve el servidor
            try {
                // Intentar convertir el texto a JSON
                const result = JSON.parse(text);
                console.log(result);  // Ver el contenido del objeto JSON
                if (result.success) {
                    const fila0 = Array.isArray(result.data) && result.data[0] ? result.data[0] : {};
                    marcarMiRegistroInv(idLocal, "ok", fila0.ID ?? Object.values(fila0)[0] ?? null);
                    //alert('Producto registrado con éxito');
                    alert('Inventario registrado con éxito codigo: ' + articulo + "  Cantidad: " + cantidad);
                    // Limpiar el formulario
                  
                    document.getElementById('codigo2').required = true; // Activa el atributo 'required'
                    document.getElementById('codigo2').disabled = false; // Habilita el campo nuevamente
                    document.getElementById('start-scan2').disabled = false;
                    document.getElementById('stop-scan2').disabled = false;

                     // Limpiar el formulario
                    document.getElementById('formInventario').reset();  // 'miFormulario' es el ID del formulario
                  document.getElementById("ubicacion").value =  localStorage.getItem("ubicacion")
                  document.getElementById("sucursal").value =  localStorage.getItem("sucursal")
                        // Regresar al principio de la página
                        window.scrollTo(0, 0);
                        inventarioDesactualizado = true; // se recarga al abrir Registros Inv.
                } else {
                    marcarMiRegistroInv(idLocal, "error");
                    const errorMessage = result.data[0].ErrorMessage;
                    if (errorMessage.includes("Violation of PRIMARY KEY")) {
                      console.log("El mensaje contiene 'Violation of PRIMARY KEY'.");
                      mostrarToast('Producto ya existe!!!', 'advertencia');
                      // Limpiar el formulario
                     document.getElementById('formInventario').reset();  // 'miFormulario' es el ID del formulario
                    
                         // Regresar al principio de la página
                         window.scrollTo(0, 0);
                         
                    } else {
                        console.error('Error:', text);
                    alert('Hubo un error al registrar el inventario: ' + text);
                    }
                    
                  
                }
            } catch (e) {
                console.error('Error al procesar la respuesta JSON:', e);
                alert('Hubo un error al procesar la respuesta del servidor',e);
            }
        })
        .catch(error => {
            console.error('Error al procesar la solicitud:', error);
            marcarMiRegistroInv(idLocal, "sin_respuesta");
            alert('No se recibió respuesta del servidor. Antes de guardar de nuevo, revise en Registros Inv. si ya quedó guardado.\n\nDetalle: ' + (error && error.message ? error.message : error));
        })
        .finally(() => bloquearGuardarInventario(false));
};

async function  deleteArticulo(event) {
    //event.preventDefault(); // Evitar recarga de la página
    const articulo = document.getElementById("articulo").value;
    const descripcion = document.getElementById("descripcionEdit").value;
    const items = document.getElementById("items").value.trim() === "" ? null: document.getElementById("items").value.trim();
    const cat1 = document.getElementById("categoriaEdit").value.charAt(0) || null;;
    const cat2 = document.getElementById("categoriaEdit").value;

    if (document.getElementById("articulo").readOnly) {
            try {
                const response = await articuloEdit("DELETE", articulo,descripcion,items,"FUNNY",cat1,cat2,0,0,0);
                console.log("DELETED ARTICULO:", response); 
                // Lógica para actualizar la fila correspondiente en la tabla
                //updateTableRowVend(id, nombre); // Función para actualizar la fila
                fetchData();
                closeModal();
                
            } catch (error) {
                console.error("Error al actualizar DELETED:", error.message);
                alert("Error al ELIMINAR ");
            }
       
    }

    
};


const procesarPedidoTabla = async (cot) => {
    for (let fila of pedidoTabla) {
        i++; // Incrementa el índice
        try {
            let eje = await cotizacionLinea("INSERT", fila.ARTICULO, fila.DESCRIPCION, fila.CANTIDAD, fila.PRECIO, fila.TOTAL, i, cot);
            console.log("Resultado:", eje);
        } catch (error) {
            console.error("Error procesando fila:", error.message);
        }
    }
};


// Función para leer el archivo como ArrayBuffer
function convertirArchivoABase64(archivo) {
    return new Promise((resolve, reject) => {
        const lector = new FileReader();
        
        lector.onload = function(event) {
          resolve(event.target.result);  // Resuelve la promesa con el resultado base64
        };
        
        lector.onerror = function(error) {
          reject(error);  // Si ocurre un error, rechaza la promesa
        };
        
        lector.readAsDataURL(archivo);  // Lee el archivo como base64
      });
}

function guardar(datos) {

}

function generarTabla(datos) { // Usaremos 'empresaActual' consistentemente para el parámetro

    const contenedorTabla = document.getElementById('contenedorTabla');
    const tablaExistente = document.getElementById('tablaDatos');

    // Elimina la tabla anterior, si existe
    if (tablaExistente) {
        tablaExistente.remove();
    }

    const section = document.getElementById('datos');

    if (!datos.length) {
        if (!document.getElementById('mensajeNoDatos')) {
            const mensaje = document.createElement('p');
            mensaje.textContent = 'No hay datos disponibles.';
            mensaje.id = 'mensajeNoDatos';
            section.appendChild(mensaje);
        }
        return;
    } else {
        const mensajeNoDatos = document.getElementById('mensajeNoDatos');
        if (mensajeNoDatos) mensajeNoDatos.remove();
    }

    const table = document.createElement('table');
    table.id = 'tablaDatos';
    table.border = '1';

    // Genera el encabezado de la tabla dinámicamente
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    
    // === CAMBIO CLAVE AQUÍ PARA FILTRAR EL ENCABEZADO ESPECÍFICAMENTE ===
    // Primero, determinamos qué columnas SE VAN A MOSTRAR en el encabezado.
    const columnasAMostrar = Object.keys(datos[0]).filter(columna => {
        // Si la empresa es 'MMAG' Y la columna es 'COSTO_PROMEDIO', la excluimos (retornamos false)
        if (empresa === 'MMAG' && columna === 'COSTO_PROMEDIO') {
            return false; 
        }
        return true; // Incluir todas las demás columnas
    });

    // Ahora iteramos sobre las columnas que decidimos mostrar para crear los th
    columnasAMostrar.forEach((columna) => {
        const th = document.createElement('th');
        th.textContent = columna;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    // Genera el cuerpo de la tabla
    const tbody = document.createElement('tbody');
    datos.forEach((fila) => {
        const tr = document.createElement('tr');

        // === CAMBIO CLAVE AQUÍ PARA FILTRAR EL CUERPO IGUAL QUE EL ENCABEZADO ===
        // Iteramos sobre las MISMAS columnas que decidimos mostrar en el encabezado
        columnasAMostrar.forEach((columna) => { 
            const td = document.createElement('td');
            const valor = fila[columna]; // Obtiene el valor de la fila para la columna actual

            // Lógica existente para formato de fecha
            if (typeof valor === 'string' && valor.includes('/Date(') && valor.includes(')/')) {
                const timestamp = valor.match(/\/Date\((-?\d+)\)\//)[1];
                const fecha = new Date(parseInt(timestamp));
                
                const dia = fecha.getDate().toString().padStart(2, '0');
                const mes = (fecha.getMonth() + 1).toString().padStart(2, '0');
                const anio = fecha.getFullYear();
                let horas = fecha.getHours();
                const minutos = fecha.getMinutes().toString().padStart(2, '0');
                const ampm = horas >= 12 ? 'PM' : 'AM';
                horas = horas % 12 || 12;
                td.textContent = `${dia}/${mes}/${anio} ${horas}:${minutos} ${ampm}`;
            }
            // Lógica existente para la columna 'ARTICULO'
            else if (columna === 'ARTICULO') {
                const enlace = document.createElement('a');
                enlace.href = `editar.html?id=${valor}`;
                enlace.textContent = valor;
                enlace.onclick = (event) => {
                    event.preventDefault();
                    editarRegistro(valor);
                };
                td.appendChild(enlace);
            }
            // Para todas las demás columnas (incluyendo COSTO_PROMEDIO si NO es MMAG)
            else {
                td.textContent = valor;
            }

            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    contenedorTabla.appendChild(table);
}

function generarTabla2(datos) {
    const contenedorTabla = document.getElementById('contenedorTabla2'); // Obtiene el contenedor de la tabla
    const tablaExistente = document.getElementById('tablaDatos2'); // Identifica la tabla existente

    // Elimina la tabla anterior, si existe
    if (tablaExistente) {
        tablaExistente.remove();
    }

    const section = document.getElementById('registrosInv');

    if (!datos.length) {
        // Verifica si ya existe el mensaje "No hay datos disponibles"
        if (!document.getElementById('mensajeNoDatos')) {
            const mensaje = document.createElement('p');
            mensaje.textContent = 'No hay datos disponibles.';
            mensaje.id = 'mensajeNoDatos';
            section.appendChild(mensaje);
        }
        return;
    } else {
        // Elimina el mensaje si los datos están disponibles
        const mensajeNoDatos = document.getElementById('mensajeNoDatos');
        if (mensajeNoDatos) mensajeNoDatos.remove();
    }
    

    const table = document.createElement('table');
    table.id = 'tablaDatos2'; // Asigna un ID único a la tabla
    table.border = '1';

    // Genera el encabezado de la tabla dinámicamente
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    Object.keys(datos[0]).forEach((columna) => {
        if(empresa != "MMAG") {
        const th = document.createElement('th');
        th.textContent = columna;
        headerRow.appendChild(th);
        }
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    // Genera el cuerpo de la tabla
    const tbody = document.createElement('tbody');
    datos.forEach((fila) => {
        const tr = document.createElement('tr');
        Object.entries(fila).forEach(([columna, valor]) => {
            
            const td = document.createElement('td');
            // Si la columna es una fecha en formato /Date(...)/, la convertimos
            if (typeof valor === 'string' && valor.includes('/Date(') && valor.includes(')/')) {
                const timestamp = valor.match(/\/Date\((-?\d+)\)\//)[1];
                const fecha = new Date(parseInt(timestamp)); // Convierte el timestamp a una fecha
                
                // Formatea la fecha y hora en el formato dd/MM/yyyy hh:mm AM/PM
                const dia = fecha.getDate().toString().padStart(2, '0');
                const mes = (fecha.getMonth() + 1).toString().padStart(2, '0');
                const anio = fecha.getFullYear();
                let horas = fecha.getHours();
                const minutos = fecha.getMinutes().toString().padStart(2, '0');
                const ampm = horas >= 12 ? 'PM' : 'AM';
                horas = horas % 12 || 12; // Convierte a formato de 12 horas
                // 1900-01-01 es la fecha "vacía" de SQL: mostrar en blanco
                td.textContent = anio <= 1900 ? "" : `${dia}/${mes}/${anio} ${horas}:${minutos} ${ampm}`;
            } else if (columna === 'ID') {
                // Convierte el ID en un enlace
                const enlace = document.createElement('a');
                enlace.href = `editar.html?id=${valor}`; // URL para editar
                enlace.textContent = valor;
                enlace.onclick = (event) => {
                    event.preventDefault(); // Evita el comportamiento por defecto
                    editarRegistro2(valor); // Llama a la función de edición
                };
                td.appendChild(enlace);
            } else {
                td.textContent = valor;
            }

            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    // Inserta la tabla al final de la sección
    //section.appendChild(table);
    contenedorTabla.appendChild(table);
    document.getElementById("filtroInput2").value="";
}

function generarTablaExist(datos) {
    const contenedorTabla = document.getElementById('contenedorTablaExist'); // Obtiene el contenedor de la tabla
    const tablaExistente = document.getElementById('tablaExist'); // Identifica la tabla existente

    // Elimina la tabla anterior, si existe
    if (tablaExistente) {
        tablaExistente.remove();
    }
    const table = document.createElement('table');
    table.id = 'tablaExist'; // Asigna un ID único a la tabla
    table.border = '1';

    // Genera el encabezado de la tabla dinámicamente
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    Object.keys(datos[0]).forEach((columna) => {
        const th = document.createElement('th');
        th.textContent = columna;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    // Genera el cuerpo de la tabla
    const tbody = document.createElement('tbody');
    datos.forEach((fila) => {
        const tr = document.createElement('tr');
        Object.entries(fila).forEach(([columna, valor]) => {
            const td = document.createElement('td');
            // Si la columna es una fecha en formato /Date(...)/, la convertimos
            if (typeof valor === 'string' && valor.includes('/Date(') && valor.includes(')/')) {
                const timestamp = valor.match(/\/Date\((-?\d+)\)\//)[1];
                const fecha = new Date(parseInt(timestamp)); // Convierte el timestamp a una fecha
                
                // Formatea la fecha y hora en el formato dd/MM/yyyy hh:mm AM/PM
                const dia = fecha.getDate().toString().padStart(2, '0');
                const mes = (fecha.getMonth() + 1).toString().padStart(2, '0');
                const anio = fecha.getFullYear();
                let horas = fecha.getHours();
                const minutos = fecha.getMinutes().toString().padStart(2, '0');
                const ampm = horas >= 12 ? 'PM' : 'AM';
                horas = horas % 12 || 12; // Convierte a formato de 12 horas
                // 1900-01-01 es la fecha "vacía" de SQL: mostrar en blanco
                td.textContent = anio <= 1900 ? "" : `${dia}/${mes}/${anio} ${horas}:${minutos} ${ampm}`;
            } else if (columna === 'ID') {
                // Convierte el ID en un enlace
                const enlace = document.createElement('a');
                enlace.href = `editar.html?id=${valor}`; // URL para editar
                enlace.textContent = valor;
                enlace.onclick = (event) => {
                    event.preventDefault(); // Evita el comportamiento por defecto
                    editarRegistro2(valor); // Llama a la función de edición
                };
                td.appendChild(enlace);
            } else {
                td.textContent = valor;
            }

            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    // Inserta la tabla al final de la sección
    //section.appendChild(table);
    contenedorTabla.appendChild(table);
    document.getElementById("filtroInput2").value="";
}

function generarTablaDatos(datos,contenedor,tabla) {
    const contenedorTabla = document.getElementById(contenedor); // Obtiene el contenedor de la tabla
    const tablaExistente = document.getElementById(tabla); // Identifica la tabla existente


     // Elimina la tabla anterior, si existe
     if (tablaExistente) {
        tablaExistente.remove();
    }

    const table = document.createElement('table');
    table.id = tabla; // Asigna un ID único a la tabla
    table.border = '1';

    // Genera el encabezado de la tabla dinámicamente
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    Object.keys(datos[0]).forEach((columna) => {
        const th = document.createElement('th');
        th.textContent = columna;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    // Genera el cuerpo de la tabla
    const tbody = document.createElement('tbody');
    datos.forEach((fila) => {
        const tr = document.createElement('tr');
        Object.entries(fila).forEach(([columna, valor]) => {
            const td = document.createElement('td');
            // Si la columna es una fecha en formato /Date(...)/, la convertimos
            if (typeof valor === 'string' && valor.includes('/Date(') && valor.includes(')/')) {
                const timestamp = valor.match(/\/Date\((-?\d+)\)\//)[1];
                const fecha = new Date(parseInt(timestamp)); // Convierte el timestamp a una fecha
                
                // Formatea la fecha y hora en el formato dd/MM/yyyy hh:mm AM/PM
                const dia = fecha.getDate().toString().padStart(2, '0');
                const mes = (fecha.getMonth() + 1).toString().padStart(2, '0');
                const anio = fecha.getFullYear();
                let horas = fecha.getHours();
                const minutos = fecha.getMinutes().toString().padStart(2, '0');
                const ampm = horas >= 12 ? 'PM' : 'AM';
                horas = horas % 12 || 12; // Convierte a formato de 12 horas
                td.textContent = `${dia}/${mes}/${anio} ${horas}:${minutos} ${ampm}`;
            } else if (columna === 'CLIENTE') {
                // Convierte el ID en un enlace
                const enlace = document.createElement('a');
                enlace.href = `editar.html?id=${valor}`; // URL para editar
                enlace.textContent = valor;
                enlace.onclick = (event) => {
                    event.preventDefault(); // Evita el comportamiento por defecto
                    seleccionarRegistro(valor); // Llama a la función de edición
                };
                td.appendChild(enlace);
            } else if (columna === 'COTIZACION') {
                // Convierte el ID en un enlace
                const enlace = document.createElement('a');
                enlace.href = `descargar.html?id=${valor}`; // URL para editar
                enlace.textContent = valor;
                enlace.onclick = (event) => {
                    event.preventDefault(); // Evita el comportamiento por defecto
                    descargarPdfCot(valor); // Llama a la función de edición
                };
                td.appendChild(enlace);
              } else if (columna === 'CODIGO') {
                // Convierte el ID en un enlace
                const cotiza = fila['COTIZACION']; // 🔸 Aquí obtienes el valor de COTIZACION
                const enlace = document.createElement('a');
                enlace.href = `descargarTicket.html?id=${cotiza}`; // URL para editar
                enlace.textContent = valor;
                enlace.onclick = (event) => {
                    event.preventDefault(); // Evita el comportamiento por defecto
                    descargarPdfCotTicket(cotiza); // Llama a la función de edición
                };
                td.appendChild(enlace);
            } else if (columna === "TOTAL") {
                    td.textContent = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(valor);
                
            } else {
                td.textContent = valor;
            }

            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    // Inserta la tabla al final de la sección
    //section.appendChild(table);
    contenedorTabla.appendChild(table);
}

function generarTabla4(datos) {
    const contenedorTabla = document.getElementById('contenedorTabla4'); // Obtiene el contenedor de la tabla
    const tablaExistente = document.getElementById('tablaDatos4'); // Identifica la tabla existente

    // Elimina la tabla anterior, si existe
    if (tablaExistente) {
        tablaExistente.remove();
    }

    const section = document.getElementById('ventas');

    if (!datos.length) {
        // Verifica si ya existe el mensaje "No hay datos disponibles"
        if (!document.getElementById('mensajeNoDatos')) {
            const mensaje = document.createElement('p');
            mensaje.textContent = 'No hay datos disponibles.';
            mensaje.id = 'mensajeNoDatos';
            section.appendChild(mensaje);
        }
        return;
    } else {
        // Elimina el mensaje si los datos están disponibles
        const mensajeNoDatos = document.getElementById('mensajeNoDatos');
        if (mensajeNoDatos) mensajeNoDatos.remove();
    }
    

    const table = document.createElement('table');
    table.id = 'tablaDatos4'; // Asigna un ID único a la tabla
    table.border = '1';

    // Genera el encabezado de la tabla dinámicamente
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    Object.keys(datos[0]).forEach((columna) => {
        const th = document.createElement('th');
        th.textContent = columna;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    // Genera el cuerpo de la tabla
    const tbody = document.createElement('tbody');
    datos.forEach((fila) => {
        const tr = document.createElement('tr');
        Object.entries(fila).forEach(([columna, valor]) => {
            const td = document.createElement('td');
            // Si la columna es una fecha en formato /Date(...)/, la convertimos
            if (typeof valor === 'string' && valor.includes('/Date(') && valor.includes(')/')) {
                const timestamp = valor.match(/\/Date\((-?\d+)\)\//)[1];
                const fecha = new Date(parseInt(timestamp)); // Convierte el timestamp a una fecha
                
                // Formatea la fecha y hora en el formato dd/MM/yyyy hh:mm AM/PM
                const dia = fecha.getDate().toString().padStart(2, '0');
                const mes = (fecha.getMonth() + 1).toString().padStart(2, '0');
                const anio = fecha.getFullYear();
                let horas = fecha.getHours();
                const minutos = fecha.getMinutes().toString().padStart(2, '0');
                const ampm = horas >= 12 ? 'PM' : 'AM';
                horas = horas % 12 || 12; // Convierte a formato de 12 horas
                td.textContent = `${dia}/${mes}/${anio} ${horas}:${minutos} ${ampm}`;
            } else if (columna === 'ACCION') {
                 // Convierte el ID en un enlace
                        const enlace = document.createElement('a');
                        enlace.href = `eliminar.html?id=${valor}` ; // URL para eliminar
                        enlace.textContent = valor;
                        enlace.style.color = 'red'; // Cambia el color a rojo
                        enlace.onclick = (event) => {
                            event.preventDefault(); // Evita el comportamiento por defecto
                            eliminarFila(enlace,"tablaDatos4"); // Llama a la función con el elemento enlace
                        };
                        td.appendChild(enlace);
            } else if (columna === 'ARTICULO') {
                 // Convierte el ID en un enlace
                 const enlace = document.createElement('a');
                 enlace.href = `editar.html?id=${valor}`; // URL para editar
                 enlace.textContent = valor;
                 enlace.onclick = (event) => {
                                            event.preventDefault(); // Evita el comportamiento por defecto
                        // Capturar el índice de la fila
                        const fila = event.target.closest('tr'); // Encuentra la fila (<tr>) más cercana al enlace
                        const indice = fila.rowIndex; // Obtén el índice de la fila
                                            console.log("Índice de la fila:", indice); // Muestra el índice en la consola
                        editarRegistroPe(indice); // Llama a la función de edición con el índice                
                };
                 td.appendChild(enlace);
            } else {
                td.textContent = valor;
            }

            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    // Inserta la tabla al final de la sección
    //section.appendChild(table);
    contenedorTabla.appendChild(table);
    document.getElementById("filtroInput2").value="";
}

function generarTabla5(datos) {
    const contenedorTabla = document.getElementById('contenedorTabla5'); // Obtiene el contenedor de la tabla
    const tablaExistente = document.getElementById('tablaDatos5'); // Identifica la tabla existente

    // Elimina la tabla anterior, si existe
    if (tablaExistente) {
        tablaExistente.remove();
    }

    // Si no hay datos (ej. la búsqueda no encontró el producto),
    // mostramos un mensaje y salimos para evitar el error de Object.keys(datos[0]).
    if (!datos || !datos.length) {
        if (!document.getElementById('mensajeNoDatos5')) {
            const mensaje = document.createElement('p');
            mensaje.textContent = 'No se encontró el producto.';
            mensaje.id = 'mensajeNoDatos5';
            contenedorTabla.appendChild(mensaje);
        }
        return;
    } else {
        const mensajeNoDatos = document.getElementById('mensajeNoDatos5');
        if (mensajeNoDatos) mensajeNoDatos.remove();
    }

    const table = document.createElement('table');
    table.id = 'tablaDatos5'; // Asigna un ID único a la tabla
    table.border = '1';

    // Genera el encabezado de la tabla dinámicamente
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    
    // === Lógica para el encabezado: Filtrar la columna 'COSTO_PROMEDIO' si empresa es 'MMAG' ===
    // Utiliza la variable global 'empresa' aquí
    const columnasAMostrar = Object.keys(datos[0]).filter(columna => {
        // Si la empresa global es 'MMAG' Y la columna es 'COSTO_PROMEDIO', la saltamos (no la incluimos)
        if (empresa === 'MMAG' && columna === 'COSTO_PROMEDIO') {
            return false; // Excluir esta columna
        }
        return true; // Incluir todas las demás columnas
    });

    columnasAMostrar.forEach((columna) => {
        const th = document.createElement('th');
        th.textContent = columna;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    // Genera el cuerpo de la tabla
    const tbody = document.createElement('tbody');
    datos.forEach((fila) => {
        const tr = document.createElement('tr');

        // === Lógica para el cuerpo: Iterar solo sobre las columnas que decidimos mostrar ===
        // Utiliza el mismo array de columnas filtradas para asegurar la consistencia con el encabezado
        columnasAMostrar.forEach((columna) => { 
            const td = document.createElement('td');
            const valor = fila[columna]; 

            // Si la columna es una fecha en formato /Date(...)/, la convertimos
            if (typeof valor === 'string' && valor.includes('/Date(') && valor.includes(')/')) {
                const timestamp = valor.match(/\/Date\((-?\d+)\)\//)[1];
                const fecha = new Date(parseInt(timestamp)); // Convierte el timestamp a una fecha
                
                // Formatea la fecha y hora en el formato dd/MM/yyyy hh:mm AM/PM
                const dia = fecha.getDate().toString().padStart(2, '0');
                const mes = (fecha.getMonth() + 1).toString().padStart(2, '0');
                const anio = fecha.getFullYear();
                let horas = fecha.getHours();
                const minutos = fecha.getMinutes().toString().padStart(2, '0');
                const ampm = horas >= 12 ? 'PM' : 'AM';
                horas = horas % 12 || 12; // Convierte a formato de 12 horas
                td.textContent = `${dia}/${mes}/${anio} ${horas}:${minutos} ${ampm}`;
            } else if (columna === 'ARTICULO') {
                // Convierte el ID en un enlace
                const enlace = document.createElement('a');
                enlace.href = `editar.html?id=${valor}`; // URL para editar
                enlace.textContent = valor;
                enlace.onclick = (event) => {
                    event.preventDefault(); // Evita el comportamiento por defecto
                    selccionarDato4(valor); // Llama a la función de edición (asegúrate de que selccionarDato4 esté definida)
                };
                td.appendChild(enlace);
            } else {
                td.textContent = valor;
            }

            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    // Inserta la tabla al final del contenedor específico
    contenedorTabla.appendChild(table);
    // document.getElementById("filtroInput5").value=""; // Línea comentada en tu original
}

function generarTabla6(datos) {
    const contenedorTabla = document.getElementById('contenedorTabla6'); // Obtiene el contenedor de la tabla
    const tablaExistente = document.getElementById('tablaDatos6'); // Identifica la tabla existente

    // Elimina la tabla anterior, si existe
    if (tablaExistente) {
        tablaExistente.remove();
    }

    const section = document.getElementById('ventas');

    if (!datos.length) {
        // Verifica si ya existe el mensaje "No hay datos disponibles"
        if (!document.getElementById('mensajeNoDatos')) {
            const mensaje = document.createElement('p');
            mensaje.textContent = 'No hay datos disponibles.';
            mensaje.id = 'mensajeNoDatos';
            section.appendChild(mensaje);
        }
        return;
    } else {
        // Elimina el mensaje si los datos están disponibles
        const mensajeNoDatos = document.getElementById('mensajeNoDatos');
        if (mensajeNoDatos) mensajeNoDatos.remove();
    }
    

    const table = document.createElement('table');
    table.id = 'tablaDatos6'; // Asigna un ID único a la tabla
    table.border = '1';

    // Genera el encabezado de la tabla dinámicamente
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    Object.keys(datos[0]).forEach((columna) => {
        const th = document.createElement('th');
        th.textContent = columna;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    // Genera el cuerpo de la tabla
    const tbody = document.createElement('tbody');
    datos.forEach((fila) => {
        const tr = document.createElement('tr');
        Object.entries(fila).forEach(([columna, valor]) => {
            const td = document.createElement('td');
            // Si la columna es una fecha en formato /Date(...)/, la convertimos
            if (typeof valor === 'string' && valor.includes('/Date(') && valor.includes(')/')) {
                const timestamp = valor.match(/\/Date\((-?\d+)\)\//)[1];
                const fecha = new Date(parseInt(timestamp)); // Convierte el timestamp a una fecha
                
                // Formatea la fecha y hora en el formato dd/MM/yyyy hh:mm AM/PM
                const dia = fecha.getDate().toString().padStart(2, '0');
                const mes = (fecha.getMonth() + 1).toString().padStart(2, '0');
                const anio = fecha.getFullYear();
                let horas = fecha.getHours();
                const minutos = fecha.getMinutes().toString().padStart(2, '0');
                const ampm = horas >= 12 ? 'PM' : 'AM';
                horas = horas % 12 || 12; // Convierte a formato de 12 horas
                td.textContent = `${dia}/${mes}/${anio} ${horas}:${minutos} ${ampm}`;
            } else if (columna === 'ACCION') {
                // Convierte el ID en un enlace
                const enlace = document.createElement('a');
                enlace.href = `eliminar2.html?id=${valor}` ; // URL para eliminar
                enlace.textContent = valor;
                enlace.style.color = 'red'; // Cambia el color a rojo
                enlace.onclick = (event) => {
                    event.preventDefault(); // Evita el comportamiento por defecto
                    eliminarFila2(enlace,"tablaDatos6"); // Llama a la función con el elemento enlace
                };
                td.appendChild(enlace);
            } else if (columna === 'ARTICULO') {
                const enlace = document.createElement('a');
                enlace.href = `editar2.html?id=${valor}`; // URL para editar
                enlace.textContent = valor;
                enlace.onclick = (event) => {
                                           event.preventDefault(); // Evita el comportamiento por defecto
                       // Capturar el índice de la fila
                       const fila = event.target.closest('tr'); // Encuentra la fila (<tr>) más cercana al enlace
                       const indice = fila.rowIndex; // Obtén el índice de la fila
                                           console.log("Índice de la fila:", indice); // Muestra el índice en la consola
                       editarRegistroPe(indice); // Llama a la función de edición con el índice                
                };
            
                td.appendChild(enlace);
            } else {
                td.textContent = valor;
            }

            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    // Inserta la tabla al final de la sección
    //section.appendChild(table);
    contenedorTabla.appendChild(table);
    //document.getElementById("filtroInput6").value="";
}

function generarTabla7(datos) {
    const contenedorTabla = document.getElementById('contenedorTabla7'); // Obtiene el contenedor de la tabla
    const tablaExistente = document.getElementById('tablaDatos7'); // Identifica la tabla existente

    // Elimina la tabla anterior, si existe
    if (tablaExistente) {
        tablaExistente.remove();
    }

    const section = document.getElementById('ventas');

    if (!datos.length) {
        // Verifica si ya existe el mensaje "No hay datos disponibles"
        if (!document.getElementById('mensajeNoDatos')) {
            const mensaje = document.createElement('p');
            mensaje.textContent = 'No hay datos disponibles.';
            mensaje.id = 'mensajeNoDatos';
            section.appendChild(mensaje);
        }
        return;
    } else {
        // Elimina el mensaje si los datos están disponibles
        const mensajeNoDatos = document.getElementById('mensajeNoDatos');
        if (mensajeNoDatos) mensajeNoDatos.remove();
    }
    

    const table = document.createElement('table');
    table.id = 'tablaDatos7'; // Asigna un ID único a la tabla
    table.border = '1';

    // Genera el encabezado de la tabla dinámicamente
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    Object.keys(datos[0]).forEach((columna) => {
        const th = document.createElement('th');
        th.textContent = columna;
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    // Genera el cuerpo de la tabla
    const tbody = document.createElement('tbody');
    datos.forEach((fila) => {
        const tr = document.createElement('tr');
        Object.entries(fila).forEach(([columna, valor]) => {
            const td = document.createElement('td');
            // Si la columna es una fecha en formato /Date(...)/, la convertimos
            if (typeof valor === 'string' && valor.includes('/Date(') && valor.includes(')/')) {
                const timestamp = valor.match(/\/Date\((-?\d+)\)\//)[1];
                const fecha = new Date(parseInt(timestamp)); // Convierte el timestamp a una fecha
                
                // Formatea la fecha y hora en el formato dd/MM/yyyy hh:mm AM/PM
                const dia = fecha.getDate().toString().padStart(2, '0');
                const mes = (fecha.getMonth() + 1).toString().padStart(2, '0');
                const anio = fecha.getFullYear();
                let horas = fecha.getHours();
                const minutos = fecha.getMinutes().toString().padStart(2, '0');
                const ampm = horas >= 12 ? 'PM' : 'AM';
                horas = horas % 12 || 12; // Convierte a formato de 12 horas
                td.textContent = `${dia}/${mes}/${anio} ${horas}:${minutos} ${ampm}`;
            } else if (columna === 'ACCION') {
             // Convierte el ID en un enlace
             const enlace = document.createElement('a');
             enlace.href = `eliminar3.html?id=${valor}` ; // URL para eliminar
             enlace.textContent = valor;
             enlace.style.color = 'red'; // Cambia el color a rojo
             enlace.onclick = (event) => {
                 event.preventDefault(); // Evita el comportamiento por defecto
                 eliminarFila3(enlace,"tablaDatos7"); // Llama a la función con el elemento enlace
             };
             td.appendChild(enlace);
            } else if (columna === 'ARTICULO') {
                const enlace = document.createElement('a');
                enlace.href = `editar3.html?id=${valor}`; // URL para editar
                enlace.textContent = valor;
                enlace.onclick = (event) => {
                                           event.preventDefault(); // Evita el comportamiento por defecto
                       // Capturar el índice de la fila
                       const fila = event.target.closest('tr'); // Encuentra la fila (<tr>) más cercana al enlace
                       const indice = fila.rowIndex; // Obtén el índice de la fila
                                           console.log("Índice de la fila:", indice); // Muestra el índice en la consola
                       editarRegistroPe(indice); // Llama a la función de edición con el índice                
               };
                td.appendChild(enlace);
            } else {
                td.textContent = valor;
            }

            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    // Inserta la tabla al final de la sección
    //section.appendChild(table);
    contenedorTabla.appendChild(table);
    //document.getElementById("filtroInput7").value="";
}

function seleccionarRegistro(id) {
    // const session = JSON.parse(localStorage.getItem("session") || "{}");
    // if (!["1", "3"].includes(session.userRole)) {
    //     return;
    // }

    if (empresa === "MMAG") {fetchDataPrecios(id);}
// Filtrar la tabla de datos para obtener el registro con el ID seleccionado
let registroSeleccionado = clientesTabla.filter(item => item.CLIENTE === id);
// Si encuentras el registro, puedes hacer algo con él, por ejemplo, mostrarlo en un formulario



if (registroSeleccionado.length > 0) {

    console.log("Registro encontrado:", registroSeleccionado[0]); 
    let tab =   localStorage.getItem("ventana") || "venta1" 
    let nombreCliente = registroSeleccionado[0].NOMBRE; // Acceder directamente a NOMBRE
 
    // ACA LLENAR LA TABLA DE PRECIOS SEGUN EL CLIENTE

    if (tab =="venta1") {
   codCliente1=id;
   document.getElementById("nombreCliente4").value = nombreCliente;
   localStorage.setItem("nombreCliente",nombreCliente);
   localStorage.setItem("codCliente1",  codCliente1);
    }
    if (tab =="venta2") {
        codCliente2=id;
        document.getElementById("nombreCliente6").value= nombreCliente;
        localStorage.setItem("nombreCliente2",nombreCliente);
        localStorage.setItem("codCliente2",  codCliente2);
    }
    if (tab =="venta3") {
        codCliente3=id;
        document.getElementById("nombreCliente7").value= nombreCliente;
        localStorage.setItem("nombreCliente3",nombreCliente);
        localStorage.setItem("codCliente3",  codCliente3);
    }
    actualizarTituloPedido(tab);

    closeModal();
} else {
    console.log("Registro no encontrado");
}
}

function editarRegistro(id) {
    const session = JSON.parse(localStorage.getItem("session") || "{}");
    if (!["1", "3"].includes(session.userRole)) {
        return;
    }
// Filtrar la tabla de datos para obtener el registro con el ID seleccionado
let registroSeleccionado = productos.filter(item => item.ARTICULO === id);
// Si encuentras el registro, puedes hacer algo con él, por ejemplo, mostrarlo en un formulario
if (registroSeleccionado.length > 0) {
    console.log("Registro encontrado:", registroSeleccionado[0]);
    cargarFormulario(registroSeleccionado[0])
    cargarBateriasEdit(id);
       // Abrir el modal
       const modal = document.getElementById("formulario");
       modal.style.display = "flex"; // Mostrar el modal
} else {
    console.log("Registro no encontrado");
}
}

// Lee las baterías del producto que se está editando y las muestra.
// `leido` marca que la lectura salió bien: si falló, al guardar NO se tocan
// (guardar una lista vacía las borraría sin que nadie lo pidiera).
async function cargarBateriasEdit(articulo) {
    const cont = document.getElementById("bateriasFilasEdit");
    limpiarBaterias("incluyeBateriasEdit", "bateriasFilasEdit");
    cont.dataset.articulo = articulo;
    cont.dataset.leido = "";
    try {
        const componentes = await fetchComponentes(articulo);
        if (cont.dataset.articulo !== articulo) return; // ya abrieron otro producto
        cont.dataset.leido = "1";
        if (componentes.length) {
            document.getElementById("incluyeBateriasEdit").checked = true;
            cont.style.display = "block";
            await pintarFilasBaterias("bateriasFilasEdit", componentes);
        }
    } catch (error) {
        console.error("Error al leer baterías:", error.message);
        mostrarToast("No se pudieron leer las baterías de este producto", 'advertencia');
    }
}

function editarRegistroPe(id) {
// Filtrar la tabla de datos para obtener el registro con el ID seleccionado

let tab =   localStorage.getItem("ventana") || "venta1" 
    if (tab =="venta1") {
    let filaSeleccionada = pedidoTabla[id-1]
        cargarFormulario4(filaSeleccionada,id-1)
    }
    if (tab =="venta2") {
        let filaSeleccionada = pedidoTabla2[id-1]
            cargarFormulario4(filaSeleccionada,id-1)
    }
    if (tab =="venta3") {
        let filaSeleccionada = pedidoTabla3[id-1]
            cargarFormulario4(filaSeleccionada,id-1)
    }

}

function editarRegistro2(id) {
    const session = JSON.parse(localStorage.getItem("session") || "{}");
    if (!["1", "3"].includes(session.userRole)) {
        return;
    }
    
   
// Filtrar la tabla de datos para obtener el registro con el ID seleccionado
let registroSeleccionado = inventarioTabla.filter(item => item.ID === id);
// Si encuentras el registro, puedes hacer algo con él, por ejemplo, mostrarlo en un formulario
if (registroSeleccionado.length > 0) {
    console.log("Registro encontrado:", registroSeleccionado[0]);
    
    cargarFormulario2(registroSeleccionado[0])
       // Abrir el modal
       const modal = document.getElementById("formulario2");
       modal.style.display = "flex"; // Mostrar el modal
} else {
    console.log("Registro no encontrado");
}
}

const articuloEdit = async (accion, articulo, descripcion, items,empresa,cat1,cat2,precio=0,precioNormal=0,precioUnitario=0,artNvo="",fardo=0,minimo=0) => {
    try {
        const response = await fetch(url + "articuloEdit", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                accion, articulo, descripcion, items,empresa,cat1,cat2,precio,precioNormal,precioUnitario,fotografia:IMAGENEDIT,artNvo,fardo,minimo
            })
        });

        if (response.ok) {
            const data = await response.json();
            document.getElementById('btn-quitarEdit').style.display = 'none';
            IMAGENEDIT=null;
      
            return data;
           
        } else {
            throw new Error(`Error en la petición. Código de estado: ${response.status}`);
        }
    } catch (error) {
        console.error("Error en la petición:", error.message);
        throw error;
    }
};

// ---- Baterías (componentes del producto, tabla ARTICULO_COMPONENTE) ----

const FILAS_BATERIAS = 1; // un solo espacio para la batería
let bateriasTabla = null; // artículos cuya descripción lleva "BATER", se piden una sola vez

const escHtml = s => String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function cargarBaterias() {
    if (bateriasTabla) return bateriasTabla;
    const response = await fetch(url + "selectBaterias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bd, empresa })
    });
    if (!response.ok) throw new Error(`la API respondió ${response.status} (¿está publicada la versión con selectBaterias?)`);
    const result = await response.json();
    if (!result.success) throw new Error((result.data && result.data[0] && result.data[0].ErrorMessage) || result.data);
    bateriasTabla = result.data || [];
    return bateriasTabla;
}

// Dibuja las filas (artículo batería + cantidad). `seleccion` = componentes ya guardados.
async function pintarFilasBaterias(contenedorId, seleccion = []) {
    const cont = document.getElementById(contenedorId);
    cont.innerHTML = "Cargando baterías…";
    let lista;
    try {
        lista = await cargarBaterias();
    } catch (error) {
        console.error("Error al cargar baterías:", error.message);
        cont.textContent = "No se pudieron cargar las baterías: " + error.message;
        return;
    }

    if (!lista.length) {
        cont.innerHTML = "No hay artículos con la palabra batería";
        return;
    }

    const opciones = lista.map(b =>
        `<option value="${escHtml(b.ARTICULO)}">${escHtml(b.DESCRIPCION)} (${escHtml(b.ARTICULO)})</option>`).join("");

    const filas = Math.max(FILAS_BATERIAS, seleccion.length);
    cont.innerHTML = "";
    for (let i = 0; i < filas; i++) {
        const fila = document.createElement("div");
        fila.className = "bateria-fila";
        fila.innerHTML = `
            <select class="bateria-art"><option value="">Seleccione batería</option>${opciones}</select>
            <input type="number" class="bateria-cant" step="1" min="0" placeholder="Cant.">`;
        const sel = seleccion[i];
        if (sel) {
            const select = fila.querySelector(".bateria-art");
            // Si el componente guardado ya no tiene "batería" en la descripción, se agrega para no perderlo
            if (!lista.some(b => b.ARTICULO === sel.ARTICULO_COMPONENTE)) {
                select.insertAdjacentHTML("beforeend",
                    `<option value="${escHtml(sel.ARTICULO_COMPONENTE)}">${escHtml(sel.DESCRIPCION || sel.ARTICULO_COMPONENTE)} (${escHtml(sel.ARTICULO_COMPONENTE)})</option>`);
            }
            select.value = sel.ARTICULO_COMPONENTE;
            fila.querySelector(".bateria-cant").value = sel.CANTIDAD;
        }
        cont.appendChild(fila);
    }
    cont.dataset.cargado = "1";
}

function toggleBaterias(checkId, contenedorId) {
    const cont = document.getElementById(contenedorId);
    if (document.getElementById(checkId).checked) {
        cont.style.display = "block";
        if (cont.dataset.cargado !== "1") pintarFilasBaterias(contenedorId);
    } else {
        cont.style.display = "none";
    }
}

function limpiarBaterias(checkId, contenedorId) {
    document.getElementById(checkId).checked = false;
    const cont = document.getElementById(contenedorId);
    cont.style.display = "none";
    cont.innerHTML = "";
    cont.dataset.cargado = "";
}

// Lee las filas llenas. Devuelve null (y avisa) si hay una fila a medias.
function leerBaterias(checkId, contenedorId) {
    if (!document.getElementById(checkId).checked) return [];
    const lista = [];
    const filas = document.querySelectorAll(`#${contenedorId} .bateria-fila`);
    for (const fila of filas) {
        const art = fila.querySelector(".bateria-art").value;
        const cant = parseFloat(fila.querySelector(".bateria-cant").value) || 0;
        if (!art && !cant) continue;
        if (!art || cant <= 0) {
            mostrarToast("Cada batería necesita artículo y cantidad mayor a cero", 'advertencia');
            return null;
        }
        lista.push({ ARTICULO_COMPONENTE: art, CANTIDAD: cant });
    }
    if (!lista.length) {
        mostrarToast("Marcó 'Incluye baterías': seleccione al menos una batería y su cantidad", 'advertencia');
        return null;
    }
    return lista;
}

async function fetchComponentes(articulo) {
    const response = await fetch(url + "articuloComponentes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bd, empresa, articulo })
    });
    const result = await response.json();
    if (!result.success) throw new Error((result.data && result.data[0] && result.data[0].ErrorMessage) || result.data);
    return result.data || [];
}

// Reemplaza los componentes del artículo (lista vacía = ya no lleva baterías)
async function guardarComponentes(articulo, componentes, articuloAnterior = "") {
    const response = await fetch(url + "guardarComponentes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bd, empresa, articulo, articuloAnterior, usuario: session.user, componentes })
    });
    const result = await response.json();
    if (!result.success) throw new Error((result.data && result.data[0] && result.data[0].ErrorMessage) || result.data);
    return result.data;
}

const cotizacionLinea = async (accion,  articulo,  descripcion,  cantidad,  precioUnitario,  total,  linea,  cotizacion) => {
    try {
        const response = await fetch(url + "cotizacionesLinea", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                accion,  articulo,  descripcion,  cantidad,  precioUnitario,  total,  linea,  cotizacion
            })
        });

        if (response.ok) {
            const data = await response.json();
            return data;
        } else {
            throw new Error(`Error en la petición. Código de estado: ${response.status}`);
        }
    } catch (error) {
        console.error("Error en la petición:", error.message);
        throw error;
    }
};

const inventarioEdit = async (accion, id, cantidad,descripcion,item,articulo,bodega) => {
    try {
        const response = await fetch(url + "inventarioEdit", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                accion, id, cantidad,bd,empresa,descripcion,item,articulo,bodega
            })
        });

        if (response.ok) {
            const data = await response.json();
            alert("Actualizado con exito a :" + cantidad);
            return data;
      
        } else {
            throw new Error(`Error en la petición. Código de estado: ${response.status}`);
        }
    } catch (error) {
        console.error("Error en la petición:", error.message);
        throw error;
    }
};
 // Función para filtrar los datos
 function filtrarDatos() {
    const filtro = document.getElementById("filtroInput").value.toLowerCase();
    const resultados = productos.filter(articulo => {
        const articuloTexto = (articulo.ARTICULO || "").toLowerCase();
        const descripcionTexto = (articulo.DESCRIPCION || "").toLowerCase();
        const itemTexto = (articulo.ITEM || "").toLowerCase();

        return articuloTexto.includes(filtro) ||
               descripcionTexto.includes(filtro) ||
               itemTexto.includes(filtro);
    });
    
    generarTabla(resultados);
    document.getElementById("filtroInput").value="";
}

// Función para filtrar los datos
function filtrarDatos2() {
    const filtro = document.getElementById("filtroInput2").value.toLowerCase();
    const resultados = inventarioTabla.filter(articulo => {
        const articuloTexto = (articulo.ARTICULO || "").toLowerCase();
        const descripcionTexto = (articulo.DESCRIPCION || "").toLowerCase();
        const itemTexto = (articulo.ITEM || "").toLowerCase();

        return articuloTexto.includes(filtro) ||
               descripcionTexto.includes(filtro) ||
               itemTexto.includes(filtro);
    });
    
    generarTabla2(resultados);
}


function filtrarDatos5() {
    const filtro = document.getElementById("filtroInput5").value.toLowerCase();
    const resultados = productos.filter(articulo => {
        const articuloTexto = (articulo.ARTICULO || "").toLowerCase();
        const descripcionTexto = (articulo.DESCRIPCION || "").toLowerCase();
        const itemTexto = (articulo.ITEM || "").toLowerCase();

        return articuloTexto.includes(filtro) ||
               descripcionTexto.includes(filtro) ||
               itemTexto.includes(filtro);
    });
    
    generarTabla5(resultados);
    document.getElementById("filtroInput5").value="";
}
function filtrarDatosClientes() {
    const filtro = document.getElementById("filtroInputCliente").value.toLowerCase();
    const resultados = clientesTabla.filter(dat => {
        const clienteTexto = (dat.CLIENTE || "").toLowerCase();
        const nombreTexto = (dat.NOMBRE || "").toLowerCase();
        const aliasTexto = (dat.ALIAS || "").toLowerCase();
        const direccionTexto = (dat.ALIAS || "").toLowerCase();

        return clienteTexto.includes(filtro) ||
               nombreTexto.includes(filtro) ||
               aliasTexto.includes(filtro)  ||
               direccionTexto.includes(filtro)
               ;
    });
    
    generarTablaDatos(resultados,"contenedorTablaClientes","tablaClientes");
}

function filtrarDatosCot() {
    const filtro = document.getElementById("filtroInputCot").value.toLowerCase();
    const resultados = cotizacionesTabla.filter(dat => {
        const clienteTexto = (dat.CODIGO || "").toLowerCase();
        const nombreTexto = (dat.NOMBRE || "").toLowerCase();
        const cot = (dat.COTIZACION ? String(dat.COTIZACION) : "").toLowerCase();
        const vendedor = (dat["EJECUTIVO DE VENTAS"] || "").toLowerCase();
        const estado = (dat.ESTADO || "").toLowerCase();

        return clienteTexto.includes(filtro) ||
               nombreTexto.includes(filtro) ||
               cot.includes(filtro)  ||
               vendedor.includes(filtro) ||
               estado.includes(filtro)
               ;
    });
    //if (resultados.length > 0) {  
        generarTablaDatos(resultados, "contenedorTablaCot", "tablaDatosCot");  
   // }
    
}
async function  saveRegistro(event) {
    event.preventDefault(); // Evitar recarga de la página
    const articulo = document.getElementById("articulo").value;
    const artNvo = document.getElementById("articuloEdit").value;
    const descripcion = document.getElementById("descripcionEdit").value;
    const items = document.getElementById("items").value.trim() === "" ? null: document.getElementById("items").value.trim();
    const cat1 = document.getElementById("categoriaEdit").value.charAt(0) || null;;
    const cat2 = document.getElementById("categoriaEdit").value;
    const precio = document.getElementById("precioEdit").value;
    const precioNormal = document.getElementById("precioNomalEdit").value;
    //const precioUnitario = document.getElementById("precioUnitEdit").value;
    const fardo = document.getElementById("piezaFardoEdit").value || 0;
    const minimo =parseFloat(document.getElementById("piezaMinimoEdit").value) || 0;
    const productoEncontrado = buscarProducto(artNvo);

    // if (productoEncontrado) {
    //     // Si el producto existe, detén el escáner y muestra un mensaje
    //     alert(`Producto encontrado en la base de datos, no se puede cambiar: ${artNvo}`);
    //     return; // Sale de la función para que no continúe
    // } 

 
    
    const baterias = leerBaterias("incluyeBateriasEdit", "bateriasFilasEdit");
    if (baterias === null) return;
    const bateriasLeidas = document.getElementById("bateriasFilasEdit").dataset.leido === "1";

    if (document.getElementById("articulo").readOnly) {
            try {
                const response = await articuloEdit("UPDATE2", articulo,descripcion,items,"FUNNY",cat1,cat2,precio,precioNormal,0,artNvo,fardo,minimo);
                console.log("Actualizado:", response);

                // Desmarcado = ya no lleva baterías (se borran). Si cambiaron la barra, pasan al código nuevo.
                if (bateriasLeidas && response && response.success !== false) {
                    const codigoFinal = artNvo.trim() || articulo;
                    try {
                        await guardarComponentes(codigoFinal, baterias, codigoFinal !== articulo ? articulo : "");
                    } catch (error) {
                        console.error("Error al guardar baterías:", error.message);
                        alert("El producto se guardó, pero las baterías no: " + error.message);
                    }
                }
                // Lógica para actualizar la fila correspondiente en la tabla
                //updateTableRowVend(id, nombre); // Función para actualizar la fila
                fetchData();
                closeModal();
                
            } catch (error) {
                console.error("Error al actualizar registro:", error.message);
                alert("Error al actualizar ");
            }
       
    }

    
};

async function  saveRegistro3(event) {
    event.preventDefault(); // Evitar recarga de la página
    const id = document.getElementById("id3").value;
    const articulo = document.getElementById("articulo3").value;
   const descripcion = document.getElementById("descripcion3").value;
    const item = document.getElementById("items3").value.trim() === "" ? null: document.getElementById("items3").value.trim();
    //const cantidad = document.getElementById("categoriaEdit").value.charAt(0) || null;;
    const cantidad = document.getElementById("cantidad3").value;
    const sucursal = document.getElementById("sucursal3").value;
    if (document.getElementById("articulo3").readOnly) {
            try {
                const response = await inventarioEdit("UPDATE", id,cantidad,descripcion,item,articulo,sucursal);
                console.log("Actualizado:", response); 
                
                fetchData2();
                closeModal();
                
            } catch (error) {
                console.error("Error al actualizar registro:", error.message);
                alert("Error al actualizar ");
            }
       
    }

    
};
async function  saveRegistroPed(event) {
    event.preventDefault(); // Evitar recarga de la página
    const id = document.getElementById("idPe").value;
    const cantidad = parseFloat(document.getElementById("cantidadPe").value);
    const precio = parseFloat(document.getElementById("precioPe").value);
    const total = parseFloat(document.getElementById("totalPe").value);

let tab =   localStorage.getItem("ventana") || "venta1"

if (tab =="venta1") {
pedidoTabla[id].CANTIDAD=cantidad;
pedidoTabla[id].PRECIO=precio;
pedidoTabla[id].TOTAL=total;
recuperarTabla(pedidoTabla);
localStorage.setItem('pedidoTabla', JSON.stringify(pedidoTabla));

}
if (tab =="venta2") {
    pedidoTabla2[id].CANTIDAD=cantidad;
    pedidoTabla2[id].PRECIO=precio;
    pedidoTabla2[id].TOTAL=total;
    recuperarTabla2(pedidoTabla2);
    localStorage.setItem('pedidoTabla2', JSON.stringify(pedidoTabla2));
}
if (tab =="venta3") {
    pedidoTabla3[id].CANTIDAD=cantidad;
    pedidoTabla3[id].PRECIO=precio;
    pedidoTabla3[id].TOTAL=total;
    recuperarTabla3(pedidoTabla3);
    localStorage.setItem('pedidoTabla3', JSON.stringify(pedidoTabla3));
}



closeModal();

   // const articulo = document.getElementById("articulo2").value;
    //const descripcion = document.getElementById("descripcionEdit").value;
    //const items = document.getElementById("items").value.trim() === "" ? null: document.getElementById("items").value.trim();
    //const cantidad = document.getElementById("categoriaEdit").value.charAt(0) || null;;
    

    
};


function closeModal() {
    (window._scanners || []).forEach(fn => {
        try {
            fn();
        } catch (e) {
            console.error("Error al detener escáner:", e);
        }
    });
    const modal= document.getElementById("formulario");
    modal.style.display = "none";
    const modal2= document.getElementById("formulario2");
    modal2.style.display = "none";
    const modal3= document.getElementById("formulario3");
    modal3.style.display = "none";
    const modal4= document.getElementById("formularioPedido");
    modal4.style.display = "none";
    const modal5= document.getElementById("formularioExist");
    modal5.style.display = "none";
    const modal6= document.getElementById("formularioClientes");
    modal6.style.display = "none";
    document.getElementById("formularioNombreInv").style.display = "none";
}

function cargarFormulario(registro) {
    // Obtener el registro con el ID correspondiente
        if (registro) {
        // Llenar los campos del formulario con los datos del registro
            document.getElementById("articulo").value = registro.ARTICULO;
            document.getElementById("articuloEdit").value="";
        document.getElementById("descripcionEdit").value = registro.DESCRIPCION;
               // Seleccionar el estado actual del registro
        document.getElementById("items").value = registro.ITEM;
        document.getElementById("categoriaEdit").value = registro.CODIGO;
        document.getElementById("precioEdit").value = registro.PRECIO_MAYOREO ?? 0;
        document.getElementById("precioNomalEdit").value = registro.PRECIO ?? 0;
        // document.getElementById("precioUnitEdit").value = registro.PRECIO_UNITARIO ?? 0;
        document.getElementById("piezaFardoEdit").value = registro.UNIDADES_FARDO ?? 0;
        document.getElementById("piezaMinimoEdit").value = registro.PUNTO_DE_REORDEN ?? 0;
        

    }
}
function cargarFormulario2(registro) {
    // Obtener el registro con el ID correspondiente
        if (registro) {
        // Llenar los campos del formulario con los datos del registro
        document.getElementById("id3").value = registro.ID;
            document.getElementById("articulo3").value = registro.ARTICULO;
        document.getElementById("descripcion3").value = registro.DESCRIPCION;
               // Seleccionar el estado actual del registro
        document.getElementById("items3").value = registro.ITEM;
        document.getElementById("cantidad3").value = registro.CANTIDAD;
        document.getElementById("sucursal3").value = registro.BODEGA;
        // PSS: lote SAP solo informativo (el UPDATE no lo modifica)
        if (empresa === "PSS") {
            document.getElementById("modal-form").classList.add("compacto");
            // ID oculto solo a la vista; sigue en el formulario para el UPDATE
            document.getElementById("id3").style.display = "none";
            document.querySelector('label[for="id3"]').style.display = "none";
            // Unidad de medida solo informativa, tomada del producto
            const prod = buscarProducto(registro.ARTICULO);
            document.getElementById("unidad3L").style.display = "";
            document.getElementById("unidad3").style.display = "";
            document.getElementById("unidad3").value = prod ? (prod.UNIDAD || "") : "";
            // Código SAP solo informativo, antes de la descripción
            document.getElementById("sap3L").style.display = "";
            document.getElementById("sap3").style.display = "";
            document.getElementById("sap3").value = prod ? (prod.CODIGO_SAP ?? "") : "";
            document.getElementById("lote3L").style.display = "";
            document.getElementById("lote3").style.display = "";
            document.getElementById("lote3").value = registro.LOTE || "";
        }
    }
}
function cargarFormulario3(registro) {
    const modal = document.getElementById("formulario3");
    modal.style.display = "flex"; // Mostrar el modal
    document.getElementById("filtroInput").value = "";
    
    // IF (empresa ==="MMAG") {


    // } 


    // // Obtener el registro con el ID correspondiente
    //     if (registro) {
    //     // Llenar los campos del formulario con los datos del registro
    //     document.getElementById("id3").value = registro.ID;
    //         document.getElementById("articulo3").value = registro.ARTICULO;
    //     document.getElementById("descripcion3").value = registro.DESCRIPCION;
    //            // Seleccionar el estado actual del registro
    //     document.getElementById("items3").value = registro.ITEM;
    //     document.getElementById("cantidad3").value = registro.CANTIDAD;
    // }
}

function cargarFormularioExist(articulo) {
    const modal = document.getElementById("formularioExist");
    modal.style.display = "flex"; // Mostrar el modal
    fetchDataExist(articulo)//obtener datos endpoint
}
function cargarFormularioClientes(control) {
    const modal = document.getElementById("formularioClientes");
    modal.style.display = "flex"; // Mostrar el modal
    document.getElementById("filtroInputCliente").value =""
    generarTablaDatos(clientesTabla,"contenedorTablaClientes","tablaClientes");

}



function cargarFormulario4(registro,index) {
    const modal = document.getElementById("formularioPedido");
    modal.style.display = "flex"; // Mostrar el modal


    document.getElementById("articuloPe").value = registro.ARTICULO;
    document.getElementById("descripcionPe").value = registro.DESCRIPCION;
    document.getElementById("cantidadPe").value = registro.CANTIDAD;
    document.getElementById("precioPe").value = registro.PRECIO;
    document.getElementById("totalPe").value = registro.TOTAL;
    document.getElementById("idPe").value  = index
}

async function fetchData() {
    try {
        // Llama al endpoint con las fechas como parámetros
        const response = await fetchReintentando(url + "selectProductos", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
              bd,  empresa
            })
        });

        if (!response.ok) {
            const textoError = await response.text().catch(() => '');
            throw new Error(`Error al obtener los datos. Status: ${response.status}. Respuesta del servidor: ${textoError}`);
        }
        const data = await response.json();
        if (data && data.length > 0) {
        productos =data
        try {
            localStorage.setItem("productosCache", JSON.stringify(data));
        } catch (e) {
            console.error("Error al guardar caché de productos:", e);
        }
        // Genera la tabla y la inserta en la sección "datos"

            generarTabla(data);
            generarTabla5(data);


        }
    } catch (error) {
        console.error('Error al obtener los datos:', error);
        if (productos && productos.length > 0) {
            // Se sigue con la lista guardada en el celular (la del último ingreso)
            mostrarToast("Sin conexión con el servidor: se usan los productos guardados (" + productos.length + ").", 'advertencia');
        } else {
            alert('Error al cargar productos: ' + error.message);
        }
    }
}

 async function fetchPrivilegios() {
     try {
         // Llama al endpoint con las fechas como parámetros
         const response = await fetch(url + "loginPrivilegios", {
             method: "POST",
             headers: {
                 "Content-Type": "application/json"
             },
             body: JSON.stringify({
              user,  bd,  empresa
             })
         });

         if (!response.ok) throw new Error('Error al obtener los datos.');
         const data = await response.json();
         if (data && data.length > 0) {
         privilegios =data
        
         }
     } catch (error) {
         console.error('Error al obtener los datos de privilegios:', error);
     }
 }



async function fetchDataPrecios(cliente) {
    try {
        // Llama al endpoint con las fechas como parámetros
        const response = await fetch(url + "selectPrecios", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
              bd,  empresa,cliente
            })
        });

        if (!response.ok) throw new Error('Error al obtener los datos.');
        const data = await response.json();
        if (data && data.length > 0) {
         productosTablaPrec =data;
         generarTabla5(productosTablaPrec)
        }
    } catch (error) {
        console.error('Error al obtener los datos:', error);
    }
}


// PSS: llena la lista de lotes SAP del artículo (mayor LibreUtilizacion primero)
async function cargarLotesSap(articulo) {
    const sel = document.getElementById("loteSap");
    sel.innerHTML = '<option value="ND">Sin lote (ND)</option>';
    if (!articulo) return;
    try {
        const response = await fetch(url + "selectLotesSap", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ articulo })
        });
        if (!response.ok) throw new Error('Error al obtener los lotes.');
        const lotes = await response.json();
        if (!Array.isArray(lotes) || lotes.length === 0) {
            mostrarToast("Artículo sin lotes en SAP", 'advertencia');
            return;
        }
        lotes.forEach(l => {
            const f = (l.FechaCaducidad || "").trim();
            const vence = /^\d{8}$/.test(f) && f !== "00000000"
                ? f.substring(6, 8) + "/" + f.substring(4, 6) + "/" + f.substring(0, 4)
                : "";
            const opt = document.createElement("option");
            opt.value = l.Lote;
            opt.textContent = `${l.Lote} | Prov: ${l.LoteProveedor || ""} | Vence: ${vence} | Libre: ${l.LibreUtilizacion}`;
            sel.appendChild(opt);
        });
        sel.selectedIndex = 1; // por defecto el de mayor LibreUtilizacion
    } catch (error) {
        console.error('Error al cargar lotes SAP:', error);
        mostrarToast("No se pudieron cargar los lotes SAP", 'advertencia');
    }
}

async function fetchData2() {
    try {
        // Llama al endpoint con las fechas como parámetros
        const response = await fetch(url + "selectInventario", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
               bd, empresa
            })
        });

        if (!response.ok) throw new Error('Error al obtener los datos.');
        const data = await response.json();
        inventarioTabla =data
        inventarioDesactualizado = false;
        // Genera la tabla y la inserta en la sección "datos"
        generarTabla2(data);
    } catch (error) {
        console.error('Error al obtener los datos:', error);
    }
}

async function fetchDataExist(articulo) {
    try {
        // Llama al endpoint con las fechas como parámetros
        const response = await fetch(url + "ConsultarExist", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                bd,empresa,articulo
            })
        });

        if (!response.ok) throw new Error('Error al obtener los datos.');
        const data = await response.json();
     
        if (data.length > 0) generarTablaExist(data); else closeModal();

    } catch (error) {
        console.error('Error al obtener los datos:', error);
    }
}

async function fetchDataClientes() {
    try {
        // Llama al endpoint con las fechas como parámetros
        const response = await fetchReintentando(url + "ConsultarClientes", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                bd,empresa
            })
        });

        if (!response.ok) {
            const textoError = await response.text().catch(() => '');
            throw new Error(`Error al obtener los datos. Status: ${response.status}. Respuesta del servidor: ${textoError}`);
        }
        const data = await response.json();
        return data;
        //clientesTabla = data;

    } catch (error) {
        console.error('Error al obtener los datos:', error);
        throw error;
    }
}
async function fetchDataCotizaciones(fi,ff) {
    const session = JSON.parse(localStorage.getItem("session") || "{}");
    
    try {
        // Llama al endpoint con las fechas como parámetros
        const response = await fetch(url + "ConsultarCotizaciones", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                bd,empresa,fi,ff,vendedor:session.vend || ""
            })
        });

        if (!response.ok) throw new Error('Error al obtener los datos.');
        const data = await response.json();
        return data;
          
    } catch (error) {
        console.error('Error al obtener los datos:', error);
    }
}

// Hacer la función accesible globalmente
window.buscarProducto = buscarProducto;