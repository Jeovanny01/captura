// =====================================================================
// Módulo de traslados (FUNNY)
// - Captura: crea el documento TR en el ERP SIN aplicar (se aplica en el ERP).
// - Recepción: quien recibe revisa cantidades, escribe su nombre y firma con el dedo.
// - Comprobante: imprimir carta / media carta / ticket 80 mm, o compartir por WhatsApp.
// Usa: url, bd, empresa, session, productos, mostrarToast, confirmarAccion (datos.js / acciones.js)
// =====================================================================

const TR_TIPOS = ["Traslado", "Producto nuevo", "Listas"];
const TR_CLAVE_BORRADOR = () => `trasladoBorrador_${empresa}_${session.user || ""}`;
const TR_CLAVE_PREF = () => `trasladoPref_${empresa}_${session.user || ""}`;

let trBodegas = [];
let trUsuarios = [];       // usuarios del login para sugerir Entrega / Revisó / Recibe
let trBorrador = null;      // traslado en captura (se guarda en el celular)
let trProductoSel = null;   // artículo elegido para agregar
let trDetalleActual = null; // { enc, lineas } del traslado abierto
let trGuardando = false;
let trEdicion = null;       // líneas en corrección del traslado abierto (solo en N, antes de revisar)
let trEdSel = null;         // artículo elegido para agregar en la corrección
let trScanner = null;
let trScanActivo = false;

// ---------------------------------------------------------------- util
function trEsc(v) {
    return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function trNum(v) {
    const n = Number(v);
    if (!isFinite(n)) return "";
    return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
}
function trFecha(txt) { // "2026-12-28 17:23:41" -> "28/12/2026 5:23 PM"
    if (!txt) return "";
    const m = String(txt).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!m) return String(txt);
    const h = Number(m[4]);
    return `${m[3]}/${m[2]}/${m[1]} ${h % 12 || 12}:${m[5]} ${h >= 12 ? "PM" : "AM"}`;
}
function trHoyISO(diasAtras = 0) {
    const d = new Date(Date.now() - diasAtras * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function trNuevoId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "tr-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
}
function trNombreBodega(cod) {
    const b = trBodegas.find(x => x.BODEGA === cod);
    return b ? b.NOMBRE : (cod || "");
}
function trPref() { try { return JSON.parse(localStorage.getItem(TR_CLAVE_PREF()) || "{}"); } catch { return {}; } }
function trGuardarPref(p) { localStorage.setItem(TR_CLAVE_PREF(), JSON.stringify({ ...trPref(), ...p })); }

// Llamada a la API: devuelve { data, lineas } o lanza Error con el mensaje del servidor
async function trApi(accion, params = {}) {
    let resp;
    try {
        resp = await fetch(url + "traslado", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ accion, bd, empresa, usuario: session.user || "", ...params })
        });
    } catch (e) {
        const err = new Error("Sin conexión con el servidor (" + e.message + ")");
        err.sinRespuesta = true;
        throw err;
    }
    if (!resp.ok) {
        const err = new Error("Error del servidor: " + resp.status);
        err.sinRespuesta = resp.status >= 500;
        throw err;
    }
    const r = await resp.json();
    if (!r.success) {
        const msg = Array.isArray(r.data) && r.data[0] && r.data[0].ErrorMessage ? r.data[0].ErrorMessage
                  : (typeof r.data === "string" ? r.data : "Error desconocido");
        throw new Error(msg);
    }
    return { data: r.data || [], lineas: r.lineas || [] };
}

// ---------------------------------------------------------------- inicio
function trMostrarVista(vista) {
    ["trVistaNuevo", "trVistaLista", "trVistaDetalle", "trVistaRecibir"].forEach(id => {
        document.getElementById(id).style.display = id === vista ? "block" : "none";
    });
    document.getElementById("trTabNuevo").classList.toggle("activo", vista === "trVistaNuevo");
    document.getElementById("trTabLista").classList.toggle("activo", vista !== "trVistaNuevo");
    if (vista !== "trVistaNuevo") trDetenerScan();
    window.scrollTo(0, 0);
    // recordar dónde quedó (al recibir se vuelve al detalle de ese traslado)
    const doc = (vista === "trVistaDetalle" || vista === "trVistaRecibir") && trDetalleActual ? trDetalleActual.enc.DOCUMENTO_INV : null;
    trGuardarPref({ vista: vista === "trVistaRecibir" ? "trVistaDetalle" : vista, vistaDoc: doc });
}
let trVistaRestaurada = false;

async function trAbrir() {
    await Promise.all([trCargarBodegas(), trCargarUsuarios()]);
    trCargarBorrador();
    trPintarCaptura();
    if (!document.getElementById("trFI").value) {
        document.getElementById("trFI").value = trHoyISO(7);
        document.getElementById("trFF").value = trHoyISO(0);
    }
    // la primera vez que se abre tras entrar, volver a la vista donde quedó
    if (!trVistaRestaurada) {
        trVistaRestaurada = true;
        const p = trPref();
        if (p.vista === "trVistaLista") await trCargarLista();
        else if (p.vista === "trVistaDetalle" && p.vistaDoc) await trAbrirDetalle(p.vistaDoc);
    }
}

async function trCargarBodegas() {
    const clave = `trasladoBodegas_${empresa}`;
    if (!trBodegas.length) {
        try { trBodegas = JSON.parse(localStorage.getItem(clave) || "[]"); } catch { trBodegas = []; }
    }
    try {
        const r = await trApi("BODEGAS");
        if (r.data.length) {
            trBodegas = r.data;
            localStorage.setItem(clave, JSON.stringify(trBodegas));
        }
    } catch (e) {
        if (!trBodegas.length) mostrarToast("No se pudieron cargar las bodegas: " + e.message, "advertencia");
    }
    const opciones = '<option value="">-- Seleccione --</option>' +
        trBodegas.map(b => `<option value="${trEsc(b.BODEGA)}">${trEsc(b.BODEGA)} - ${trEsc(b.NOMBRE)}</option>`).join("");
    ["trOrigen", "trDestino"].forEach(id => {
        const sel = document.getElementById(id);
        const valor = sel.value;
        sel.innerHTML = opciones;
        sel.value = valor;
    });
    const filtro = document.getElementById("trFiltroBodega");
    const vf = filtro.value;
    filtro.innerHTML = '<option value="">Todas las bodegas</option>' +
        trBodegas.map(b => `<option value="${trEsc(b.BODEGA)}">${trEsc(b.NOMBRE)}</option>`).join("");
    filtro.value = vf;
}

// Usuarios del login: sugerencias para Entrega y Revisó, como "30 - DELMY"
function trEtiquetaUsuario(u) { return u.NOMBRE && u.NOMBRE !== u.USUARIO ? `${u.USUARIO} - ${u.NOMBRE}` : u.USUARIO; }
function trUsuarioLogin() {
    const u = trUsuarios.find(x => String(x.USUARIO).toUpperCase() === String(session.user || "").toUpperCase());
    return u ? trEtiquetaUsuario(u) : (session.user || "");
}
async function trCargarUsuarios() {
    const clave = `trasladoUsuarios_${empresa}`;
    if (!trUsuarios.length) {
        try { trUsuarios = JSON.parse(localStorage.getItem(clave) || "[]"); } catch { trUsuarios = []; }
    }
    try {
        const r = await trApi("USUARIOS");
        if (r.data.length) { trUsuarios = r.data; localStorage.setItem(clave, JSON.stringify(trUsuarios)); }
    } catch { /* solo son sugerencias */ }
    document.getElementById("trUsuariosLista").innerHTML =
        trUsuarios.map(u => `<option value="${trEsc(trEtiquetaUsuario(u))}"></option>`).join("");
    // Entrega: el usuario que inició sesión, si está vacío
    if (trBorrador && !trBorrador.entrega) {
        trBorrador.entrega = trUsuarioLogin();
        document.getElementById("trEntrega").value = trBorrador.entrega;
        trGuardarBorrador();
    }
}

// ---------------------------------------------------------------- borrador
function trBorradorVacio() {
    const p = trPref();
    return { clienteId: trNuevoId(), tipo: p.tipo || "Traslado", origen: p.origen || "", destino: p.destino || "",
             referencia: "", entrega: trUsuarioLogin(), reviso: "", cajas: "", bolsas: "", notas: "", lineas: [] };
}
function trCargarBorrador() {
    if (trBorrador) return;
    try { trBorrador = JSON.parse(localStorage.getItem(TR_CLAVE_BORRADOR()) || "null"); } catch { trBorrador = null; }
    if (!trBorrador) trBorrador = trBorradorVacio();
    if (!trBorrador.entrega) trBorrador.entrega = trUsuarioLogin();
}
function trGuardarBorrador() {
    localStorage.setItem(TR_CLAVE_BORRADOR(), JSON.stringify(trBorrador));
}
function trLeerEncabezado() {
    const v = id => document.getElementById(id).value;
    Object.assign(trBorrador, {
        tipo: v("trTipo"), origen: v("trOrigen"), destino: v("trDestino"), referencia: v("trReferencia").trim(),
        entrega: v("trEntrega").trim(), cajas: "", bolsas: "", // total cajas / bolsas ya no se piden
        notas: v("trNotas").trim()
    });
    trGuardarBorrador();
}

function trPintarCaptura() {
    const b = trBorrador;
    const set = (id, val) => { document.getElementById(id).value = val ?? ""; };
    document.getElementById("trTipo").innerHTML = TR_TIPOS.map(t => `<option>${t}</option>`).join("");
    set("trTipo", b.tipo); set("trOrigen", b.origen); set("trDestino", b.destino); set("trReferencia", b.referencia);
    set("trEntrega", b.entrega);
    set("trNotas", b.notas);
    trModoCaptura();
    trMarcarBodegas();
    trPintarLineas();
}
// Salida y destino no pueden ser la misma bodega: se deshabilita en el otro combo y, si coinciden, se limpia lo que se acaba de elegir
function trMarcarBodegas() {
    const ori = document.getElementById("trOrigen"), des = document.getElementById("trDestino");
    [...des.options].forEach(o => { o.disabled = !!o.value && o.value === ori.value; });
    [...ori.options].forEach(o => { o.disabled = !!o.value && o.value === des.value; });
}
function trEvitarMismaBodega(cambio) {
    const ori = document.getElementById("trOrigen"), des = document.getElementById("trDestino");
    if (ori.value && ori.value === des.value) {
        (cambio === "trOrigen" ? ori : des).value = ""; // se rechaza lo que se acaba de elegir
        mostrarToast("La salida y el destino no pueden ser la misma bodega", "advertencia");
        trLeerEncabezado();
    }
    trMarcarBodegas();
}

// Tipo "Listas": se digitan los FARDOS y las piezas salen solas (fardos × piezas por fardo).
// En los demás tipos es al revés: se digitan las piezas y los fardos se calculan.
// Suma de fardos (vienen como texto: "2", "2.5"; lo que no sea número no suma)
function trSumaFardos(lista, campo) {
    return lista.reduce((s, l) => s + (Number(String(l[campo] ?? "").replace(",", ".")) || 0), 0);
}
function trEsLista(tipo) { return String(tipo || "").toLowerCase() === "listas"; }
function trPcsFardo(articulo) {
    const p = productos.find(x => x.ARTICULO === articulo);
    return Number(p && p.UNIDADES_FARDO) || 0;
}
function trCalcPiezas(p, fardos) {
    const uf = Number(p && p.UNIDADES_FARDO), f = Number(String(fardos ?? "").replace(",", "."));
    if (!(uf > 0) || !(f > 0)) return "";
    return trNum(Math.round(f * uf * 100) / 100);
}
function trModoCaptura() {
    const lista = trEsLista(document.getElementById("trTipo").value);
    const cant = document.getElementById("trCantidad"), far = document.getElementById("trFardos");
    cant.closest("div").style.order = lista ? 2 : "";
    far.closest("div").style.order = lista ? 1 : "";
    document.querySelector('label[for="trCantidad"]').textContent = lista ? "Piezas (se calculan: fardos × pcs por fardo)" : "Piezas";
    document.querySelector('label[for="trFardos"]').textContent = lista ? "Fardos" : "Fardos (se calcula, puede corregirlo)";
    far.classList.toggle("tr-solo-lectura", !lista);
    cant.classList.toggle("tr-solo-lectura", lista);
    far.inputMode = lista ? "decimal" : "text";
    trBloquearPiezas();
}
// En Listas las piezas NO se digitan: salen de los fardos. Excepción: artículo sin piezas por fardo.
function trBloquearPiezas() {
    const lista = trEsLista(document.getElementById("trTipo").value);
    const sinUf = trProductoSel && !(Number(trProductoSel.UNIDADES_FARDO) > 0);
    document.getElementById("trCantidad").readOnly = lista && !sinUf;
}
function trActualizarPiezas() {
    if (!trEsLista(document.getElementById("trTipo").value)) return;
    const pcs = trCalcPiezas(trProductoSel, document.getElementById("trFardos").value);
    if (pcs !== "" || !trProductoSel || Number(trProductoSel.UNIDADES_FARDO) > 0) document.getElementById("trCantidad").value = pcs;
}

function trPintarLineas() {
    const cont = document.getElementById("trLineas");
    const lineas = trBorrador.lineas;
    if (!lineas.length) {
        cont.innerHTML = '<p class="tr-vacio">Aún no hay artículos. Escanee o busque un artículo y presione Agregar.</p>';
    } else {
        const total = lineas.reduce((s, l) => s + Number(l.cantidad || 0), 0);
        cont.innerHTML = `<table class="tr-tabla"><thead><tr><th>#</th><th>Artículo</th><th>Fardos</th><th>Pcs</th><th></th></tr></thead><tbody>` +
            lineas.map((l, i) => `<tr>
                <td>${i + 1}</td>
                <td><b>${trEsc(l.item || l.articulo)}</b> ${trEsc(l.descripcion)}${l.obs ? `<div class="tr-obs">${trEsc(l.obs)}</div>` : ""}
                    <div class="tr-ex" data-exl="${i}"></div></td>
                <td>${trEsc(l.fardos)}</td>
                <td class="tr-num">${trNum(l.cantidad)}</td>
                <td><button type="button" class="tr-quitar" data-i="${i}" title="Quitar">✕</button></td></tr>`).join("") +
            `</tbody><tfoot><tr><td></td><td>${lineas.length} artículo(s)</td><td class="tr-num"><b>${trNum(trSumaFardos(lineas, "fardos"))}</b></td><td class="tr-num"><b>${trNum(total)}</b></td><td></td></tr></tfoot></table>`;
        trExEnLineas(cont, lineas, document.getElementById("trOrigen").value);
    }
    document.getElementById("trBtnGuardar").disabled = !lineas.length || trGuardando;
    trBloquearBodegas(lineas.length > 0);
}
// Con artículos ya digitados no se cambian salida ni destino (la existencia y el documento dependen de ellas)
function trBloquearBodegas(bloquear) {
    const ori = document.getElementById("trOrigen"), des = document.getElementById("trDestino");
    ori.disabled = des.disabled = bloquear;
    let nota = document.getElementById("trBodegasNota");
    if (!nota) {
        nota = document.createElement("div");
        nota.id = "trBodegasNota";
        nota.className = "tr-gris tr-ancho";
        des.closest("div").insertAdjacentElement("afterend", nota);
    }
    nota.textContent = bloquear ? "🔒 Salida y destino bloqueados porque ya hay artículos. Para cambiarlos, quite los artículos o borre la captura." : "";
    nota.style.display = bloquear ? "" : "none";
}

// ---------------------------------------------------------------- artículo
// Fardos = piezas / UNIDADES_FARDO del artículo (se llena solo y se puede corregir a mano). Ej: 24 pcs con 12 por fardo = "2"; 30 pcs = "2.5"; 7 pcs = "0.58"
function trCalcFardos(p, cantidad) {
    const uf = Number(p && p.UNIDADES_FARDO), c = Number(cantidad);
    if (!(uf > 0) || !(c > 0)) return "";
    const f = Math.round(c / uf * 100) / 100; // fardo incompleto en decimal: 30 pcs con 12 por fardo = 2.5
    return trNum(f > 0 ? f : 0.01);
}
function trActualizarFardos() {
    if (trEsLista(document.getElementById("trTipo").value)) return; // en Listas los fardos se digitan
    document.getElementById("trFardos").value = trCalcFardos(trProductoSel, document.getElementById("trCantidad").value);
}
function trBuscarCodigo(codigo) {
    const cod = (codigo || "").trim().toUpperCase();
    if (!cod) return [];
    const igual = v => String(v ?? "").trim().toUpperCase() === cod;
    return productos.filter(p => igual(p.ARTICULO) || igual(p.ITEM));
}
function trElegirProducto(p) {
    trProductoSel = p;
    document.getElementById("trCodigo").value = p.ARTICULO;
    document.getElementById("trProducto").innerHTML =
        `<b>${trEsc(p.ITEM || "")}</b> ${trEsc(p.DESCRIPCION || "")} <span class="tr-gris">(${trEsc(p.ARTICULO)})${Number(p.UNIDADES_FARDO) > 0 ? " · " + trNum(p.UNIDADES_FARDO) + " pcs por fardo" : " · sin unidades por fardo"}</span>`;
    const lista = trEsLista(document.getElementById("trTipo").value);
    if (lista) trActualizarPiezas(); else trActualizarFardos();
    document.getElementById("trResultados").innerHTML = "";
    document.getElementById("trExistencia").textContent = "";
    trMostrarExistencia(p.ARTICULO);
    trBloquearPiezas();
    if (lista && !(Number(p.UNIDADES_FARDO) > 0)) mostrarToast("Este artículo no tiene piezas por fardo: escriba las piezas a mano", "advertencia");
    document.getElementById(lista ? "trFardos" : "trCantidad").focus();
}
async function trMostrarExistencia(articulo) {
    const origen = document.getElementById("trOrigen").value;
    const el = document.getElementById("trExistencia");
    if (!origen) { el.textContent = "Seleccione la bodega de salida para ver la existencia"; return; }
    try {
        const m = await trExistencias(origen, [articulo]);
        if (trProductoSel && trProductoSel.ARTICULO === articulo) {
            const ex = m.get(articulo) ?? 0;
            const ya = trPedido(trBorrador.lineas, articulo);
            el.innerHTML = `Existencia en ${trEsc(trNombreBodega(origen))}: <b>${trNum(ex)}</b>${ya ? ` · ya en este traslado: ${trNum(ya)}` : ""}`;
            el.classList.toggle("tr-ex-no", ex - ya <= 0);
        }
    } catch { /* la existencia es solo informativa */ }
}

// ---------------------------------------------------------------- existencias de la bodega de salida
// Se piden juntas (acción EXISTENCIAS) y se guardan un minuto para no repetir la consulta a cada rato.
let trExCache = { bodega: "", hora: 0, m: new Map() };
function trExOlvidar() { trExCache.hora = 0; }
async function trExistencias(bodega, arts) {
    if (!bodega) return new Map();
    if (trExCache.bodega !== bodega || Date.now() - trExCache.hora > 60000) trExCache = { bodega, hora: Date.now(), m: new Map() };
    const faltan = [...new Set(arts)].filter(a => a && !trExCache.m.has(a));
    if (faltan.length) {
        const r = await trApi("EXISTENCIAS", { bodega, datos: JSON.stringify(faltan) });
        faltan.forEach(a => trExCache.m.set(a, 0));
        r.data.forEach(x => trExCache.m.set(x.ARTICULO, Number(x.CANT_DISPONIBLE) || 0));
    }
    return trExCache.m;
}
// piezas de un artículo en todas las líneas (puede venir repetido)
function trPedido(lineas, articulo) {
    return lineas.reduce((s, l) => s + (l.articulo === articulo ? Number(l.cantidad) || 0 : 0), 0);
}
// Artículos del traslado que no alcanzan: [{ articulo, nombre, hay, van }]
async function trFaltantes(bodega, lineas) {
    const m = await trExistencias(bodega, lineas.map(l => l.articulo));
    const vistos = new Set(), res = [];
    lineas.forEach(l => {
        if (vistos.has(l.articulo)) return;
        vistos.add(l.articulo);
        const hay = m.get(l.articulo) ?? 0, van = trPedido(lineas, l.articulo);
        if (van > hay) res.push({ articulo: l.articulo, nombre: l.item || l.articulo, hay, van });
    });
    return res;
}
// Llena los <span data-ex="ARTICULO"> de una lista de búsqueda
async function trExEnResultados(cont, lista, bodega) {
    if (!bodega || !cont) return;
    try {
        const m = await trExistencias(bodega, lista.map(p => p.ARTICULO));
        cont.querySelectorAll("[data-ex]").forEach(el => {
            const v = m.get(el.dataset.ex) ?? 0;
            el.textContent = "Exist: " + trNum(v);
            el.classList.toggle("tr-ex-no", v <= 0);
        });
    } catch { /* informativo */ }
}
// Llena los <div data-exl="i"> de una tabla de líneas y marca las que no alcanzan
async function trExEnLineas(cont, lineas, bodega) {
    if (!bodega || !cont || !lineas.length) return;
    try {
        const m = await trExistencias(bodega, lineas.map(l => l.articulo));
        cont.querySelectorAll("[data-exl]").forEach(el => {
            const l = lineas[Number(el.dataset.exl)];
            if (!l) return;
            const hay = m.get(l.articulo) ?? 0, van = trPedido(lineas, l.articulo);
            const falta = van > hay;
            el.textContent = `Exist. ${trNombreBodega(bodega)}: ${trNum(hay)}${falta ? ` · NO ALCANZA (van ${trNum(van)})` : ""}`;
            el.classList.toggle("tr-ex-no", falta);
            const fila = el.closest("tr");
            if (fila) fila.classList.toggle("tr-fila-dif", falta);
        });
    } catch { /* informativo */ }
}
function trTextoFaltantes(bodega, faltan) {
    if (!faltan.length) return "";
    return `\n\n⚠ ${faltan.length} artículo(s) NO alcanzan la existencia de ${trNombreBodega(bodega)}:\n` +
        faltan.slice(0, 8).map(f => `• ${f.nombre}: hay ${trNum(f.hay)}, van ${trNum(f.van)}`).join("\n") +
        (faltan.length > 8 ? `\n• … y ${faltan.length - 8} más` : "") +
        "\nSe puede guardar, pero al revisar no dejará dar la salida mientras no alcance.";
}
function trAvisoNoAlcanza(bodega, f) {
    mostrarToast(`No alcanza en ${trNombreBodega(bodega)}: ${f.nombre} hay ${trNum(f.hay)}, van ${trNum(f.van)}. La línea sí se guardó.`, "advertencia");
}
function trResolverCodigo(codigo) {
    const lista = trBuscarCodigo(codigo);
    if (lista.length === 1) { trElegirProducto(lista[0]); return true; }
    if (lista.length > 1) { trPintarResultados(lista); return true; }
    trProductoSel = null;
    document.getElementById("trProducto").textContent = "";
    mostrarToast("Código no existe en artículos: " + codigo, "advertencia");
    return false;
}
function trBuscarNombre() {
    const txt = document.getElementById("trCodigo").value.trim().toUpperCase();
    if (txt.length < 2) { mostrarToast("Escriba al menos 2 letras o el código", "advertencia"); return; }
    const exacto = trBuscarCodigo(txt);
    if (exacto.length === 1) { trElegirProducto(exacto[0]); return; }
    if (exacto.length > 1) { trPintarResultados(exacto); return; }
    const palabras = txt.split(/\s+/);
    const lista = productos.filter(p => {
        const t = `${p.ARTICULO} ${p.ITEM} ${p.DESCRIPCION}`.toUpperCase();
        return palabras.every(w => t.includes(w));
    }).slice(0, 40);
    if (!lista.length) { mostrarToast("No existe en artículos: " + txt, "advertencia"); return; }
    trPintarResultados(lista);
}
function trPintarResultados(lista) {
    window._trResultados = lista;
    document.getElementById("trResultados").innerHTML = lista.map((p, i) =>
        `<div class="tr-resultado" data-i="${i}"><b>${trEsc(p.ITEM || "")}</b> ${trEsc(p.DESCRIPCION || "")} <span class="tr-gris">${trEsc(p.ARTICULO)}</span> <span class="tr-ex" data-ex="${trEsc(p.ARTICULO)}"></span></div>`).join("");
    trExEnResultados(document.getElementById("trResultados"), lista, document.getElementById("trOrigen").value);
}
function trAgregarLinea() {
    if (!trProductoSel) {
        const cod = document.getElementById("trCodigo").value.trim();
        if (!cod || !trResolverCodigo(cod) || !trProductoSel) return;
    }
    const cantidad = Number(document.getElementById("trCantidad").value);
    if (!(cantidad > 0)) {
        const lista = trEsLista(document.getElementById("trTipo").value) && Number(trProductoSel.UNIDADES_FARDO) > 0;
        mostrarToast(lista ? "Escriba los fardos" : "Escriba la cantidad (piezas)", "advertencia");
        document.getElementById(lista ? "trFardos" : "trCantidad").focus();
        return;
    }
    const p = trProductoSel;
    const repetida = trBorrador.lineas.findIndex(l => l.articulo === p.ARTICULO);
    if (repetida >= 0 && !confirm(`${p.ITEM || p.ARTICULO} ya está en la línea ${repetida + 1}. ¿Agregarlo otra vez?`)) return;
    trBorrador.lineas.push({
        articulo: p.ARTICULO, item: p.ITEM || "", descripcion: p.DESCRIPCION || "",
        cantidad, fardos: document.getElementById("trFardos").value.trim(), obs: document.getElementById("trObs").value.trim()
    });
    trGuardarBorrador();
    trProductoSel = null;
    ["trCodigo", "trCantidad", "trFardos", "trObs"].forEach(id => { document.getElementById(id).value = ""; });
    document.getElementById("trProducto").textContent = "";
    document.getElementById("trExistencia").textContent = "";
    trPintarLineas();
    const origen = document.getElementById("trOrigen").value;
    trFaltantes(origen, trBorrador.lineas)
        .then(f => { const mio = f.find(x => x.articulo === p.ARTICULO); if (mio) trAvisoNoAlcanza(origen, mio); else mostrarToast("Agregado", "exito"); })
        .catch(() => mostrarToast("Agregado", "exito"));
}

// ---------------------------------------------------------------- escáner
function trIniciarScan() {
    if (trScanActivo) return;
    if (typeof prepararPitidoTr === "function") prepararPitidoTr();
    trScanner = new Html5Qrcode("trReader");
    const lado = Math.min(window.innerWidth * 0.6, window.innerHeight * 0.6);
    const config = {
        fps: 10, qrbox: { width: lado, height: lado * 0.67 },
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE, Html5QrcodeSupportedFormats.CODE_128,
                           Html5QrcodeSupportedFormats.CODE_39, Html5QrcodeSupportedFormats.EAN_13]
    };
    let leido = false;
    const alLeer = texto => {
        if (leido) return;
        leido = true;
        pitidoTr();
        trDetenerScan();
        document.getElementById("trCodigo").value = texto.trim();
        trResolverCodigo(texto.trim());
    };
    const listo = () => {
        trScanActivo = true;
        document.getElementById("trBtnScan").disabled = true;
        document.getElementById("trBtnStop").disabled = false;
    };
    trScanner.start({ facingMode: { exact: "environment" } }, config, alLeer).then(listo).catch(() => {
        Html5Qrcode.getCameras().then(devs => {
            if (!devs || !devs.length) { alert("No se encontraron cámaras."); return; }
            const atras = devs.find(d => d.label.toLowerCase().includes("back"));
            trScanner.start((atras || devs[devs.length - 1]).id, config, alLeer).then(listo)
                .catch(e => alert("No se pudo iniciar la cámara.\n\n" + e));
        }).catch(e => alert("No se pudo acceder a la cámara.\n\n" + e));
    });
}
function trDetenerScan() {
    if (!trScanner || !trScanActivo) return;
    trScanActivo = false;
    trScanner.stop().then(() => trScanner.clear()).catch(() => {});
    document.getElementById("trBtnScan").disabled = false;
    document.getElementById("trBtnStop").disabled = true;
}
let trAudio;
function prepararPitidoTr() {
    try { trAudio = trAudio || new (window.AudioContext || window.webkitAudioContext)(); trAudio.resume(); } catch { }
}
function pitidoTr() {
    if (!trAudio) return;
    const o = trAudio.createOscillator(), g = trAudio.createGain();
    o.frequency.value = 1000; o.connect(g); g.connect(trAudio.destination);
    g.gain.setValueAtTime(1, trAudio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, trAudio.currentTime + 0.2);
    o.start(); o.stop(trAudio.currentTime + 0.2);
}

// ---------------------------------------------------------------- guardar
async function trGuardar() {
    if (trGuardando) return;
    trLeerEncabezado();
    const b = trBorrador;
    if (!b.origen || !b.destino) { mostrarToast("Seleccione bodega de salida y de destino", "advertencia"); return; }
    if (b.origen === b.destino) { mostrarToast("La salida y el destino no pueden ser la misma bodega", "advertencia"); return; }
    if (!b.lineas.length) { mostrarToast("Agregue al menos un artículo", "advertencia"); return; }
    const piezas = b.lineas.reduce((s, l) => s + Number(l.cantidad || 0), 0);
    let aviso = "";
    try { aviso = trTextoFaltantes(b.origen, await trFaltantes(b.origen, b.lineas)); } catch { /* informativo */ }
    if (!confirm(`Guardar ${b.tipo.toLowerCase()}\nDe: ${trNombreBodega(b.origen)}\nPara: ${trNombreBodega(b.destino)}\n${b.lineas.length} artículo(s), ${trNum(piezas)} piezas.\n\nSe creará el documento TR en el ERP. Al revisarlo se descuenta del origen.${aviso}`)) return;

    trGuardarPref({ tipo: b.tipo, origen: b.origen, destino: b.destino });
    trGuardando = true;
    const btn = document.getElementById("trBtnGuardar");
    btn.disabled = true; btn.textContent = "Guardando…";
    try {
        const datos = JSON.stringify({
            clienteId: b.clienteId, tipo: b.tipo, origen: b.origen, destino: b.destino, referencia: b.referencia,
            entrega: b.entrega, cajas: b.cajas === "" ? null : Number(b.cajas),
            bolsas: b.bolsas === "" ? null : Number(b.bolsas), notas: b.notas,
            lineas: b.lineas.map(l => ({ articulo: l.articulo, cantidad: Number(l.cantidad), fardos: l.fardos, obs: l.obs }))
        });
        const r = await trApi("CREAR", { datos });
        const doc = r.data[0] && r.data[0].DOCUMENTO_INV;
        trExOlvidar();
        // Guardado: limpiar la captura (el mismo clienteId evita duplicar si se reintenta)
        trBorrador = trBorradorVacio();
        trGuardarBorrador();
        trLimpiarEntrada();
        trPintarCaptura();
        mostrarToast(`Traslado ${doc} guardado`, "exito");
        await trAbrirDetalle(doc);
    } catch (e) {
        alert((e.sinRespuesta
            ? "No se recibió respuesta del servidor. El traslado sigue en pantalla: presione Guardar otra vez (no se duplica)."
            : "No se pudo guardar el traslado.") + "\n\nDetalle: " + e.message);
    } finally {
        trGuardando = false;
        btn.textContent = "💾 Guardar traslado";
        trPintarLineas();
    }
}

// Limpia lo que quedó escrito en la entrada de artículo (código, piezas, fardos, observación)
function trLimpiarEntrada() {
    trProductoSel = null;
    ["trCodigo", "trCantidad", "trFardos", "trObs"].forEach(id => { document.getElementById(id).value = ""; });
    ["trProducto", "trExistencia", "trResultados"].forEach(id => { document.getElementById(id).innerHTML = ""; });
}
async function trDescartar() {
    if (!trBorrador.lineas.length && !trBorrador.referencia) { trBorrador = trBorradorVacio(); trPintarCaptura(); return; }
    if (!confirm("¿Borrar la captura actual? Se perderán los artículos agregados.")) return;
    trBorrador = trBorradorVacio();
    trGuardarBorrador();
    trLimpiarEntrada();
    trPintarCaptura();
}

// ---------------------------------------------------------------- lista
// Filtro por estado: N elaborado, E en tránsito, R recibido (incluye los aplicados en el ERP)
function trFiltrarEstado(lista) {
    const f = document.getElementById("trFiltroEstado").value;
    if (!f) return lista;
    return lista.filter(t => f === "R" ? (t.ESTADO === "R" || t.APLICADO === "S") : (t.APLICADO === f && t.ESTADO !== "R"));
}
async function trCargarLista() {
    trMostrarVista("trVistaLista");
    const cont = document.getElementById("trListado");
    cont.innerHTML = "<p>Cargando…</p>";
    try {
        const r = await trApi("LISTAR", {
            fi: document.getElementById("trFI").value, ff: document.getElementById("trFF").value,
            bodega: document.getElementById("trFiltroBodega").value
        });
        const lista = trFiltrarEstado(r.data);
        if (!lista.length) { cont.innerHTML = '<p class="tr-vacio">No hay traslados con esos filtros.</p>'; return; }
        cont.innerHTML = `<p class="tr-gris">${lista.length} traslado(s)</p>` + lista.map(t => {
            const recibido = t.ESTADO === "R";
            const estado = recibido
                ? (Number(t.DIFERENCIAS) > 0 ? `<span class="tr-badge tr-dif">Recibido con ${t.DIFERENCIAS} diferencia(s)</span>` : `<span class="tr-badge tr-ok">Recibido</span>`)
                : `<span class="tr-badge tr-pend">Pendiente de recibir</span>`;
            const erp = `<span class="tr-badge ${TR_ESTADO_ERP_CLASE[t.APLICADO] || "tr-dif"}">${trEstadoErp(t.APLICADO)}</span>`;
            return `<div class="tr-card" data-doc="${trEsc(t.DOCUMENTO_INV)}">
                <div><b>${trEsc(t.DOCUMENTO_INV)}</b> · ${trEsc(t.TIPO || "")} <span class="tr-gris">${trFecha(t.FECHA_CREA)}</span></div>
                <div>${trEsc(t.ORIGEN_NOMBRE)} → ${trEsc(t.DESTINO_NOMBRE)}</div>
                <div class="tr-gris">${t.LINEAS} artículo(s), ${trNum(t.PIEZAS)} pcs · ${trEsc(t.USUARIO)}${recibido ? " · recibió " + trEsc(t.RECIBE) : ""}</div>
                <div>${t.FECHA_REVISA ? `<span class="tr-badge tr-ok">Revisado</span>` : `<span class="tr-badge tr-gris2">Sin revisar</span>`} ${estado} ${erp}</div></div>`;
        }).join("");
    } catch (e) {
        cont.innerHTML = `<p class="tr-error">No se pudo cargar la lista: ${trEsc(e.message)}</p>`;
    }
}

// Estado del TR en el ERP (DOCUMENTO_INV.APROBADO)
const TR_ESTADO_ERP = { N: "Sin salida", E: "En tránsito", S: "Aplicado", X: "Borrado en ERP" };
const TR_ESTADO_ERP_CLASE = { N: "tr-gris2", E: "tr-pend", S: "tr-ok", X: "tr-dif" };
function trEstadoErp(a) { return TR_ESTADO_ERP[a] || "Borrado en ERP"; }

// ---------------------------------------------------------------- detalle
async function trAbrirDetalle(doc) {
    trMostrarVista("trVistaDetalle");
    trGuardarPref({ vista: "trVistaDetalle", vistaDoc: doc });
    trEdicion = null; trEdSel = null;
    const cont = document.getElementById("trDetalle");
    cont.innerHTML = "<p>Cargando…</p>";
    try {
        const r = await trApi("DETALLE", { documento: doc });
        if (!r.data.length) throw new Error("No se encontró el traslado " + doc);
        trDetalleActual = { enc: r.data[0], lineas: r.lineas };
        trPintarDetalle();
    } catch (e) {
        cont.innerHTML = `<p class="tr-error">${trEsc(e.message)}</p>`;
    }
}
// Revisar y corregir: solo administradores (1) e inventarios (3). Los vendedores (2) solo elaboran y reciben.
function trPuedeRevisar() { return ["1", "3"].includes(String(session.userRole)); }
function trPuedeEditar(t) { return trPuedeRevisar() && t.APLICADO === "N" && !t.FECHA_REVISA && t.ESTADO !== "R"; }
function trPintarDetalle() {
    if (trEdicion) return trPintarEdicion();
    const { enc: t, lineas } = trDetalleActual;
    const recibido = t.ESTADO === "R";
    const hayRec = lineas.some(l => l.CANT_RECIBIDA !== null && l.CANT_RECIBIDA !== undefined && Number(l.CANT_RECIBIDA) !== Number(l.CANTIDAD));
    const total = lineas.reduce((s, l) => s + Number(l.CANTIDAD || 0), 0);
    document.getElementById("trDetalle").innerHTML = `
        <h3>${trEsc(t.TIPO || "Traslado")} ${trEsc(t.DOCUMENTO_INV)}</h3>
        <div class="tr-datos">
            <div><span>Salida:</span> ${trEsc(t.ORIGEN_NOMBRE)}</div>
            <div><span>Destino:</span> ${trEsc(t.DESTINO_NOMBRE)}</div>
            ${t.TOTAL_CAJAS != null ? `<div><span>Cajas:</span> ${t.TOTAL_CAJAS}</div>` : ""}
            ${t.TOTAL_BOLSAS != null ? `<div><span>Bolsas:</span> ${t.TOTAL_BOLSAS}</div>` : ""}
            <div><span>Inventario:</span> ${trEstadoErp(t.APLICADO)}</div>
            <div class="tr-ancho"><span>Referencia:</span> ${trEsc(t.REFERENCIA)}</div>
            ${t.NOTAS ? `<div class="tr-ancho"><span>Notas:</span> ${trEsc(t.NOTAS)}</div>` : ""}
        </div>
        <div class="tr-eventos">
            <div class="tr-evento tr-hecho">✔ <b>Elaborado</b> · ${trFecha(t.FECHA_CREA)}<br>
                ${trEsc(t.USUARIO_NOMBRE || t.USUARIO)} ${t.USUARIO ? `<span class="tr-gris">(usuario ${trEsc(t.USUARIO)})</span>` : ""}
                ${t.ENTREGA ? `<br>Entrega: ${trEsc(t.ENTREGA)}` : ""}</div>
            ${t.FECHA_MODIFICA ? `<div class="tr-evento tr-hecho">✎ <b>Artículos corregidos</b> · ${trFecha(t.FECHA_MODIFICA)}
                ${t.USUARIO_MODIFICA ? `<span class="tr-gris">(usuario ${trEsc(t.USUARIO_MODIFICA)})</span>` : ""}</div>` : ""}
            ${t.FECHA_REVISA
                ? `<div class="tr-evento tr-hecho">✔ <b>Revisado</b> · ${trFecha(t.FECHA_REVISA)}<br>
                    ${trEsc(t.REVISO)} ${t.USUARIO_REVISA ? `<span class="tr-gris">(usuario ${trEsc(t.USUARIO_REVISA)})</span>` : ""}
                    ${t.NOTAS_REVISA ? `<br>${trEsc(t.NOTAS_REVISA)}` : ""}</div>`
                : t.APLICADO !== "N"
                ? `<div class="tr-evento">○ <b>Revisado</b> · ${t.APLICADO === "X" ? "el documento fue borrado en el ERP" : "ya se aplicó en el ERP"}</div>`
                : !trPuedeRevisar()
                ? `<div class="tr-evento">○ <b>Revisado</b> · pendiente<div class="tr-gris">La revisión (dar la salida) la hace administración o inventarios.</div></div>`
                : `<div class="tr-evento">○ <b>Revisado</b> · pendiente
                    <div class="tr-gris">Al revisar se descuenta de ${trEsc(t.ORIGEN_NOMBRE)} y queda en tránsito. Ya no se podrá borrar.</div>
                    <label for="trRevisa">Quién revisa</label>
                    <input type="text" id="trRevisa" maxlength="80" list="trUsuariosLista" autocomplete="off" value="${trEsc(trUsuarioLogin())}">
                    <label for="trNotasRevisa">Notas (opcional)</label>
                    <input type="text" id="trNotasRevisa" maxlength="400">
                    <button type="button" id="trBtnRevisar" class="tr-btn-principal">🔍 Revisar y dar salida</button></div>`}
            ${recibido
                ? `<div class="tr-evento tr-hecho">✔ <b>Recibido</b> · ${trFecha(t.FECHA_RECIBE)}<br>
                    ${trEsc(t.RECIBE)} ${t.USUARIO_RECIBE ? `<span class="tr-gris">(usuario ${trEsc(t.USUARIO_RECIBE)})</span>` : ""}</div>`
                : `<div class="tr-evento">○ <b>Recibido</b> · pendiente</div>`}
        </div>
        ${trPuedeEditar(t) ? `<button type="button" id="trBtnEditar" class="tr-btn-sec">✏️ Corregir artículos (cantidad, fardos, quitar o agregar)</button>` : ""}
        <table class="tr-tabla"><thead><tr><th>#</th><th>Artículo</th><th>Fardos</th><th>Pcs</th>${hayRec ? "<th>Recib.</th>" : ""}</tr></thead><tbody>
        ${lineas.map((l, i) => {
            const dif = hayRec && Number(l.CANT_RECIBIDA) !== Number(l.CANTIDAD);
            return `<tr class="${dif ? "tr-fila-dif" : ""}"><td>${i + 1}</td>
            <td><b>${trEsc(l.ITEM || l.ARTICULO)}</b> ${trEsc(l.DESCRIPCION)}
                ${l.OBSERVACION ? `<div class="tr-obs">${trEsc(l.OBSERVACION)}</div>` : ""}
                ${l.OBS_RECIBE ? `<div class="tr-obs">Recibe: ${trEsc(l.OBS_RECIBE)}</div>` : ""}
                ${t.APLICADO === "N" ? `<div class="tr-ex" data-exl="${i}"></div>` : ""}</td>
            <td>${trEsc(l.FARDOS)}</td><td class="tr-num">${trNum(l.CANTIDAD)}</td>
            ${hayRec ? `<td class="tr-num">${trNum(l.CANT_RECIBIDA)}</td>` : ""}</tr>`;
        }).join("")}
        </tbody><tfoot><tr><td></td><td>${lineas.length} artículo(s)</td><td class="tr-num"><b>${trNum(trSumaFardos(lineas, "FARDOS"))}</b></td><td class="tr-num"><b>${trNum(total)}</b></td>${hayRec ? "<td></td>" : ""}</tr></tfoot></table>
        ${recibido ? `<div class="tr-recibido">
            <div><b>Firma de recibido:</b> ${trEsc(t.RECIBE)}</div>
            ${t.NOTAS_RECIBE ? `<div>${trEsc(t.NOTAS_RECIBE)}</div>` : ""}
            ${t.FIRMA ? `<img src="${trEsc(t.FIRMA)}" alt="Firma" class="tr-firma-img">` : ""}</div>`
          : t.APLICADO === "E" || t.APLICADO === "S"
          ? `<button type="button" class="tr-btn-principal" id="trBtnRecibir">✍️ Recibir y firmar</button>`
          : t.APLICADO === "N" ? `<p class="tr-gris">Para recibir, primero hay que revisarlo (dar la salida del origen).</p>` : ""}
        <div class="tr-acciones">
            <button type="button" data-imp="carta">🖨️ Carta</button>
            <button type="button" data-imp="media">🖨️ Media carta</button>
            <button type="button" data-imp="ticket">🧾 Ticket 80mm</button>
            <button type="button" id="trBtnWhatsapp">📲 WhatsApp</button>
        </div>`;
    if (t.APLICADO === "N")
        trExEnLineas(document.getElementById("trDetalle"), lineas.map(l => ({ articulo: l.ARTICULO, cantidad: l.CANTIDAD })), t.BODEGA_ORIGEN);
}

// ---------------------------------------------------------------- corregir artículos (en N, antes de revisar)
function trEmpezarEdicion() {
    trEdicion = trDetalleActual.lineas.map(l => ({
        articulo: l.ARTICULO, item: l.ITEM || "", descripcion: l.DESCRIPCION || "",
        cantidad: Number(l.CANTIDAD), fardos: l.FARDOS || "", obs: l.OBSERVACION || ""
    }));
    trEdSel = null;
    trPintarEdicion();
}
function trEdTotal() { return trEdicion.reduce((s, l) => s + (Number(l.cantidad) || 0), 0); }
function trPintarEdicion() {
    const t = trDetalleActual.enc;
    document.getElementById("trDetalle").innerHTML = `
        <h3>Corregir ${trEsc(t.DOCUMENTO_INV)}</h3>
        <div class="tr-gris">${trEsc(t.ORIGEN_NOMBRE)} → ${trEsc(t.DESTINO_NOMBRE)}. Cambie piezas, fardos u observación, quite o agregue artículos y presione Guardar cambios.</div>
        <table class="tr-tabla tr-edicion"><thead><tr><th>#</th><th>Artículo</th><th>Fardos</th><th>Pcs</th><th></th></tr></thead><tbody>
        ${trEdicion.map((l, i) => `<tr>
            <td>${i + 1}</td>
            <td><b>${trEsc(l.item || l.articulo)}</b> ${trEsc(l.descripcion)}
                <div class="tr-ex" data-exl="${i}"></div>
                <input type="text" class="tr-ed-obs" data-i="${i}" maxlength="200" placeholder="Observación" value="${trEsc(l.obs)}"></td>
            <td><input type="text" class="tr-ed-fardos" data-i="${i}" maxlength="20" value="${trEsc(l.fardos)}"></td>
            <td><input type="number" class="tr-ed-cant${trEsLista(t.TIPO) && trPcsFardo(l.articulo) ? " tr-solo-lectura" : ""}" data-i="${i}" min="0" step="any" inputmode="decimal" value="${trEsc(l.cantidad)}"${trEsLista(t.TIPO) && trPcsFardo(l.articulo) ? " readonly" : ""}></td>
            <td><button type="button" class="tr-quitar" data-quitar="${i}" title="Quitar">✕</button></td></tr>`).join("")}
        </tbody><tfoot><tr><td></td><td>${trEdicion.length} artículo(s)</td><td class="tr-num"><b id="trEdFardos">${trNum(trSumaFardos(trEdicion, "fardos"))}</b></td><td class="tr-num"><b id="trEdTotal">${trNum(trEdTotal())}</b></td><td></td></tr></tfoot></table>
        <div class="tr-ed-agregar">
            <label for="trEdCodigo">Agregar artículo</label>
            <div class="tr-botones">
                <input type="text" id="trEdCodigo" placeholder="Código, barra o nombre" autocomplete="off">
                <input type="number" id="trEdCant" placeholder="${trEsLista(t.TIPO) ? "Fardos" : "Pcs"}" min="0" step="any" inputmode="decimal">
                <button type="button" id="trEdBtnAgregar">➕ Agregar</button>
            </div>
            <div id="trEdProducto" class="tr-gris"></div>
            <div id="trEdResultados"></div>
        </div>
        <div class="tr-botones">
            <button type="button" id="trEdGuardar" class="tr-btn-principal">💾 Guardar cambios</button>
            <button type="button" id="trEdCancelar" class="tr-btn-sec">Cancelar</button>
        </div>`;
    trExEnLineas(document.querySelector("#trDetalle .tr-edicion"), trEdicion, t.BODEGA_ORIGEN);
}
function trEdInput(e) {
    const el = e.target, i = Number(el.dataset.i);
    if (!trEdicion || !(i >= 0) || !trEdicion[i]) return;
    const l = trEdicion[i];
    const lista = trEsLista(trDetalleActual.enc.TIPO);
    if (el.classList.contains("tr-ed-obs")) l.obs = el.value;
    else if (el.classList.contains("tr-ed-fardos")) {
        l.fardos = el.value;
        document.getElementById("trEdFardos").textContent = trNum(trSumaFardos(trEdicion, "fardos"));
        if (lista) { // Listas: los fardos mandan, las piezas salen solas
            const pcs = trCalcPiezas(productos.find(x => x.ARTICULO === l.articulo), l.fardos);
            if (pcs !== "") {
                l.cantidad = Number(pcs);
                const inp = document.querySelector(`#trDetalle .tr-ed-cant[data-i="${i}"]`);
                if (inp) inp.value = pcs;
                document.getElementById("trEdTotal").textContent = trNum(trEdTotal());
        document.getElementById("trEdFardos").textContent = trNum(trSumaFardos(trEdicion, "fardos"));
                trExEnLineas(document.querySelector("#trDetalle .tr-edicion"), trEdicion, trDetalleActual.enc.BODEGA_ORIGEN);
            }
        }
    }
    else if (el.classList.contains("tr-ed-cant")) {
        l.cantidad = el.value === "" ? "" : Number(el.value);
        const f = lista ? "" : trCalcFardos(productos.find(x => x.ARTICULO === l.articulo), l.cantidad);
        if (f) {
            l.fardos = f;
            const inp = document.querySelector(`#trDetalle .tr-ed-fardos[data-i="${i}"]`);
            if (inp) inp.value = f;
        }
        document.getElementById("trEdTotal").textContent = trNum(trEdTotal());
        document.getElementById("trEdFardos").textContent = trNum(trSumaFardos(trEdicion, "fardos"));
        trExEnLineas(document.querySelector("#trDetalle .tr-edicion"), trEdicion, trDetalleActual.enc.BODEGA_ORIGEN);
    }
}
function trEdElegir(p) {
    trEdSel = p;
    document.getElementById("trEdCodigo").value = p.ARTICULO;
    const el = document.getElementById("trEdProducto");
    el.innerHTML = `<b>${trEsc(p.ITEM || "")}</b> ${trEsc(p.DESCRIPCION || "")} <span class="tr-ex" data-ex="${trEsc(p.ARTICULO)}"></span>`;
    trExEnResultados(el, [p], trDetalleActual.enc.BODEGA_ORIGEN);
    document.getElementById("trEdResultados").innerHTML = "";
    document.getElementById("trEdCant").focus();
}
function trEdBuscar() {
    const txt = document.getElementById("trEdCodigo").value.trim().toUpperCase();
    if (!txt) { mostrarToast("Escriba el código o el nombre", "advertencia"); return false; }
    let lista = trBuscarCodigo(txt);
    if (!lista.length && txt.length >= 2) {
        const palabras = txt.split(/\s+/);
        lista = productos.filter(p => palabras.every(w => `${p.ARTICULO} ${p.ITEM} ${p.DESCRIPCION}`.toUpperCase().includes(w))).slice(0, 40);
    }
    if (lista.length === 1) { trEdElegir(lista[0]); return true; }
    if (!lista.length) { mostrarToast("No existe en artículos: " + txt, "advertencia"); return false; }
    window._trEdResultados = lista;
    document.getElementById("trEdResultados").innerHTML = lista.map((p, i) =>
        `<div class="tr-resultado" data-edres="${i}"><b>${trEsc(p.ITEM || "")}</b> ${trEsc(p.DESCRIPCION || "")} <span class="tr-gris">${trEsc(p.ARTICULO)}</span> <span class="tr-ex" data-ex="${trEsc(p.ARTICULO)}"></span></div>`).join("");
    trExEnResultados(document.getElementById("trEdResultados"), lista, trDetalleActual.enc.BODEGA_ORIGEN);
    return false;
}
function trEdAgregar() {
    const cod = document.getElementById("trEdCodigo").value.trim();
    if (!trEdSel || trEdSel.ARTICULO !== cod) { trEdSel = null; if (!trEdBuscar()) return; }
    const p = trEdSel;
    const lista = trEsLista(trDetalleActual.enc.TIPO);
    const valor = Number(document.getElementById("trEdCant").value);
    if (!(valor > 0)) { mostrarToast(lista ? "Escriba los fardos" : "Escriba la cantidad (piezas)", "advertencia"); document.getElementById("trEdCant").focus(); return; }
    // Listas: se digitan fardos y las piezas salen solas; si el artículo no tiene pcs por fardo, las piezas se escriben en la línea
    const cantidad = lista ? (Number(trCalcPiezas(p, valor)) || "") : valor;
    const fardos = lista ? trNum(valor) : trCalcFardos(p, valor);
    const repetida = trEdicion.findIndex(l => l.articulo === p.ARTICULO);
    if (repetida >= 0 && !confirm(`${p.ITEM || p.ARTICULO} ya está en la línea ${repetida + 1}. ¿Agregarlo otra vez?`)) return;
    if (lista && cantidad === "") mostrarToast("Este artículo no tiene piezas por fardo: escriba las piezas en la línea", "advertencia");
    trEdicion.push({ articulo: p.ARTICULO, item: p.ITEM || "", descripcion: p.DESCRIPCION || "", cantidad, fardos, obs: "" });
    trEdSel = null;
    trPintarEdicion();
    const origen = trDetalleActual.enc.BODEGA_ORIGEN;
    trFaltantes(origen, trEdicion)
        .then(f => { const mio = f.find(x => x.articulo === p.ARTICULO); if (mio) trAvisoNoAlcanza(origen, mio); else mostrarToast("Agregado", "exito"); })
        .catch(() => mostrarToast("Agregado", "exito"));
    document.getElementById("trEdCodigo").focus();
}
function trEdQuitar(i) {
    const l = trEdicion[i];
    if (!l || !confirm(`¿Quitar ${l.item || l.articulo} ${l.descripcion}?`)) return;
    trEdicion.splice(i, 1);
    trPintarEdicion();
}
async function trEdGuardar() {
    if (trGuardando) return;
    if (!trEdicion.length) { alert("El traslado no puede quedar sin artículos."); return; }
    const mal = trEdicion.findIndex(l => !(Number(l.cantidad) > 0));
    if (mal >= 0) { mostrarToast(`Línea ${mal + 1}: escriba la cantidad (piezas)`, "advertencia"); return; }
    const doc = trDetalleActual.enc.DOCUMENTO_INV, origen = trDetalleActual.enc.BODEGA_ORIGEN;
    let aviso = "";
    try { aviso = trTextoFaltantes(origen, await trFaltantes(origen, trEdicion)); } catch { /* informativo */ }
    if (!confirm(`Guardar los cambios de ${doc}\n\n${trEdicion.length} artículo(s), ${trNum(trEdTotal())} pcs.${aviso}`)) return;
    trGuardando = true;
    try {
        await trApi("EDITAR", { documento: doc, datos: JSON.stringify({ lineas: trEdicion.map(l => ({
            articulo: l.articulo, cantidad: Number(l.cantidad), fardos: String(l.fardos || "").trim(), obs: String(l.obs || "").trim() })) }) });
        trExOlvidar();
        mostrarToast("Cambios guardados", "exito");
    } catch (e) {
        alert("No se pudieron guardar los cambios.\n\nDetalle: " + e.message);
        return;
    } finally {
        trGuardando = false;
    }
    await trAbrirDetalle(doc);
}

// ---------------------------------------------------------------- revisar
async function trMarcarRevisado() {
    if (trGuardando) return;
    const reviso = document.getElementById("trRevisa").value.trim();
    if (!reviso) { mostrarToast("Escriba quién revisa", "advertencia"); document.getElementById("trRevisa").focus(); return; }
    const enc = trDetalleActual.enc;
    if (!confirm(`Revisar ${enc.DOCUMENTO_INV} (${reviso})\n\nSe descuentan las piezas de ${enc.ORIGEN_NOMBRE} y el traslado queda EN TRÁNSITO hasta que lo reciban en ${enc.DESTINO_NOMBRE}.\n\nDespués ya no se puede borrar.`)) return;
    trGuardando = true;
    const doc = trDetalleActual.enc.DOCUMENTO_INV;
    try {
        await trApi("REVISAR", { documento: doc, datos: JSON.stringify({ reviso, notas: document.getElementById("trNotasRevisa").value.trim() }) });
        trExOlvidar();
        mostrarToast("Revisado: salió del origen, queda en tránsito", "exito");
    } catch (e) {
        if (!/ya fue revisado/i.test(e.message)) { alert("No se pudo revisar.\n\nDetalle: " + e.message); return; }
    } finally {
        trGuardando = false;
    }
    await trAbrirDetalle(doc);
}

// ---------------------------------------------------------------- recibir
function trAbrirRecibir() {
    const { enc: t, lineas } = trDetalleActual;
    trMostrarVista("trVistaRecibir");
    document.getElementById("trRecibirTitulo").textContent = `Recibir ${t.DOCUMENTO_INV}: ${t.ORIGEN_NOMBRE} → ${t.DESTINO_NOMBRE}`;
    document.getElementById("trRecibirLineas").innerHTML =
        `<table class="tr-tabla"><thead><tr><th>Artículo</th><th>Pcs</th></tr></thead><tbody>` +
        lineas.map(l => `<tr><td><b>${trEsc(l.ITEM || l.ARTICULO)}</b> ${trEsc(l.DESCRIPCION)}
                ${l.OBSERVACION ? `<div class="tr-obs">${trEsc(l.OBSERVACION)}</div>` : ""}
                <input type="text" class="tr-rec-obs" data-linea="${l.LINEA}" placeholder="Observación (ej. no viene)"></td>
            <td class="tr-num">${trNum(l.CANTIDAD)}</td></tr>`).join("") +
        `</tbody></table>`;
    document.getElementById("trRecibe").value = trUsuarioLogin();
    document.getElementById("trNotasRecibe").value = "";
    trFirma.limpiar();
    setTimeout(() => trFirma.ajustar(), 50);
}

const trFirma = {
    canvas: null, ctx: null, dibujando: false, hayTrazo: false,
    iniciar() {
        this.canvas = document.getElementById("trFirma");
        this.ctx = this.canvas.getContext("2d");
        const pos = e => {
            const r = this.canvas.getBoundingClientRect();
            return [(e.clientX - r.left) * (this.canvas.width / r.width), (e.clientY - r.top) * (this.canvas.height / r.height)];
        };
        this.canvas.addEventListener("pointerdown", e => {
            e.preventDefault();
            this.canvas.setPointerCapture(e.pointerId);
            this.dibujando = true;
            const [x, y] = pos(e);
            this.ctx.beginPath(); this.ctx.moveTo(x, y);
        });
        this.canvas.addEventListener("pointermove", e => {
            if (!this.dibujando) return;
            e.preventDefault();
            const [x, y] = pos(e);
            this.ctx.lineTo(x, y); this.ctx.stroke();
            this.hayTrazo = true;
        });
        const fin = () => { this.dibujando = false; };
        this.canvas.addEventListener("pointerup", fin);
        this.canvas.addEventListener("pointercancel", fin);
        this.ajustar();
    },
    ajustar() { // tamaño interno = tamaño en pantalla (borra la firma)
        if (!this.canvas) return;
        const ancho = Math.max(280, Math.round(this.canvas.getBoundingClientRect().width || 320));
        this.canvas.width = ancho;
        this.canvas.height = Math.round(ancho * 0.45);
        this.limpiar();
    },
    limpiar() {
        if (!this.ctx) return;
        this.ctx.fillStyle = "#fff";
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        this.ctx.strokeStyle = "#0b2a6f"; this.ctx.lineWidth = 2.5; this.ctx.lineCap = "round"; this.ctx.lineJoin = "round";
        this.hayTrazo = false;
    },
    imagen() { // PNG reducido a 400 px de ancho
        const ancho = 400, alto = Math.round(400 * this.canvas.height / this.canvas.width);
        const c = document.createElement("canvas");
        c.width = ancho; c.height = alto;
        const x = c.getContext("2d");
        x.fillStyle = "#fff"; x.fillRect(0, 0, ancho, alto);
        x.drawImage(this.canvas, 0, 0, ancho, alto);
        return c.toDataURL("image/png");
    }
};

async function trConfirmarRecibido() {
    if (trGuardando) return;
    const recibe = document.getElementById("trRecibe").value.trim();
    if (!recibe) { mostrarToast("Escriba el nombre de quien recibe", "advertencia"); document.getElementById("trRecibe").focus(); return; }
    if (!trFirma.hayTrazo) { mostrarToast("Falta la firma con el dedo", "advertencia"); return; }
    // La cantidad no se cambia al recibir: entra al destino lo enviado (como el ERP). Solo se anotan observaciones.
    const lineas = trDetalleActual.lineas.map(l => ({
        linea: l.LINEA, recibido: Number(l.CANTIDAD),
        obs: (document.querySelector(`.tr-rec-obs[data-linea="${l.LINEA}"]`) || { value: "" }).value.trim()
    }));
    const piezas = lineas.reduce((t, l) => t + l.recibido, 0);
    if (!confirm(`Confirmar recibido por ${recibe}\n\nEntran a ${trDetalleActual.enc.DESTINO_NOMBRE}: ${lineas.length} artículo(s), ${trNum(piezas)} pcs.\n\nDespués no se puede cambiar.`)) return;

    trGuardando = true;
    const btn = document.getElementById("trBtnConfirmarRec");
    btn.disabled = true; btn.textContent = "Guardando…";
    const doc = trDetalleActual.enc.DOCUMENTO_INV;
    try {
        await trApi("RECIBIR", {
            documento: doc,
            datos: JSON.stringify({ recibe, firma: trFirma.imagen(), notas: document.getElementById("trNotasRecibe").value.trim(),
                                    lineas: lineas.map(({ linea, recibido, obs }) => ({ linea, recibido, obs })) })
        });
        mostrarToast("Recibido guardado", "exito");
        await trAbrirDetalle(doc);
    } catch (e) {
        // Si la respuesta se perdió pero sí se guardó, al reintentar dirá "ya fue recibido"
        if (/ya fue recibido/i.test(e.message)) { await trAbrirDetalle(doc); mostrarToast("Ya estaba recibido", "info"); }
        else alert("No se pudo guardar el recibido.\n\nDetalle: " + e.message);
    } finally {
        trGuardando = false;
        btn.disabled = false; btn.textContent = "✅ Confirmar recibido";
    }
}

// ---------------------------------------------------------------- comprobante (impresión)
// "2 fdo" o, en Listas, "2 fdo × 12 pcs"
function trTextoFardo(l, lista) {
    if (!l.FARDOS) return "";
    const uf = lista ? trPcsFardo(l.ARTICULO) : 0;
    return uf ? `${l.FARDOS} fdo × ${trNum(uf)} pcs` : `${l.FARDOS} fdo`;
}
function trHtmlComprobante(formato, det = trDetalleActual) {
    const { enc: t, lineas } = det;
    const hayRec = lineas.some(l => l.CANT_RECIBIDA !== null && l.CANT_RECIBIDA !== undefined && Number(l.CANT_RECIBIDA) !== Number(l.CANTIDAD));
    const total = lineas.reduce((s, l) => s + Number(l.CANTIDAD || 0), 0);
    const titulo = (t.TIPO || "Traslado").toUpperCase();
    const firma = t.FIRMA ? `<img src="${trEsc(t.FIRMA)}" class="firma">` : "";
    // Listas: se muestran fardos, piezas por fardo y piezas
    const lista = trEsLista(t.TIPO);
    const totFardos = trSumaFardos(lineas, "FARDOS");

    if (formato === "ticket") {
        return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${trEsc(t.DOCUMENTO_INV)}</title><style>
            @page { size: 80mm auto; margin: 3mm; }
            body { font-family: Arial, sans-serif; font-size: 11px; width: 72mm; margin: 0; color: #000; }
            h1 { font-size: 15px; text-align: center; margin: 2px 0; } .c { text-align: center; }
            hr { border: 0; border-top: 1px dashed #000; margin: 4px 0; }
            table { width: 100%; border-collapse: collapse; } td { vertical-align: top; padding: 1px 0; }
            .n { text-align: right; white-space: nowrap; padding-left: 4px; } .o { font-style: italic; }
            .firma { width: 60mm; display: block; margin: 2px auto; }
        </style></head><body>
            <h1>FUNNY TOYS</h1><div class="c"><b>${titulo}</b><br>${trEsc(t.DOCUMENTO_INV)}<br>${trFecha(t.FECHA_CREA)}</div><hr>
            <div><b>Salida:</b> ${trEsc(t.ORIGEN_NOMBRE)}</div><div><b>Destino:</b> ${trEsc(t.DESTINO_NOMBRE)}</div>
            <div><b>Elaboró:</b> ${trEsc(t.USUARIO_NOMBRE || t.USUARIO)} ${trFecha(t.FECHA_CREA)}</div>${t.ENTREGA ? `<div><b>Entrega:</b> ${trEsc(t.ENTREGA)}</div>` : ""}${t.FECHA_REVISA ? `<div><b>Revisó:</b> ${trEsc(t.REVISO)} ${trFecha(t.FECHA_REVISA)}</div>` : ""}
            <hr><table><tr><td><b>Artículo</b></td><td class="n"><b>Pcs</b></td>${hayRec ? '<td class="n"><b>Rec</b></td>' : ""}</tr>
            ${lineas.map(l => `<tr><td>${trEsc(l.ITEM || l.ARTICULO)} ${trEsc(l.DESCRIPCION)}${trTextoFardo(l, lista) ? ` (${trEsc(trTextoFardo(l, lista))})` : ""}
                ${l.OBSERVACION ? `<div class="o">${trEsc(l.OBSERVACION)}</div>` : ""}${l.OBS_RECIBE ? `<div class="o">Rec: ${trEsc(l.OBS_RECIBE)}</div>` : ""}</td>
                <td class="n">${trNum(l.CANTIDAD)}</td>${hayRec ? `<td class="n">${trNum(l.CANT_RECIBIDA)}</td>` : ""}</tr>`).join("")}
            </table><hr><div><b>${lineas.length} artículo(s) · ${trNum(totFardos)} fardos · ${trNum(total)} pcs</b></div>
            ${t.TOTAL_CAJAS != null ? `<div>Cajas: ${t.TOTAL_CAJAS}</div>` : ""}${t.TOTAL_BOLSAS != null ? `<div>Bolsas: ${t.TOTAL_BOLSAS}</div>` : ""}
            ${t.NOTAS ? `<div>Notas: ${trEsc(t.NOTAS)}</div>` : ""}<hr>
            ${t.ESTADO === "R" ? `<div class="c"><b>Recibido por:</b> ${trEsc(t.RECIBE)}<br>${trFecha(t.FECHA_RECIBE)}</div>${firma}
                ${t.NOTAS_RECIBE ? `<div>${trEsc(t.NOTAS_RECIBE)}</div>` : ""}`
              : `<br><br><div class="c">______________________<br>Recibe (nombre y firma)</div>`}
        </body></html>`;
    }

    const media = formato === "media";
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${trEsc(t.DOCUMENTO_INV)}</title><style>
        @page { size: ${media ? "5.5in 8.5in" : "letter"}; margin: ${media ? "8mm" : "12mm"}; }
        body { font-family: Arial, sans-serif; font-size: ${media ? "10px" : "12px"}; color: #000; margin: 0; }
        .enc { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #000; padding-bottom: 4px; }
        h1 { font-size: ${media ? "20px" : "28px"}; margin: 0; letter-spacing: 1px; }
        .doc { text-align: right; font-size: ${media ? "12px" : "14px"}; }
        .datos { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 16px; margin: 8px 0; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #000; padding: ${media ? "2px 3px" : "4px 5px"}; vertical-align: top; }
        th { background: #eee; } .n { text-align: right; white-space: nowrap; } .o { font-style: italic; font-size: 90%; }
        tfoot td { font-weight: bold; }
        .firmas { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-top: ${media ? "14px" : "30px"}; text-align: center; }
        .linea { border-top: 1px solid #000; padding-top: 2px; margin-top: ${media ? "30px" : "45px"}; }
        .firma { max-height: ${media ? "55px" : "80px"}; max-width: 100%; display: block; margin: 0 auto -${media ? "30px" : "45px"}; }
        .pie { margin-top: 8px; font-size: 90%; color: #333; }
    </style></head><body>
        <div class="enc"><div><b>FUNNY TOYS</b><h1>${titulo}</h1></div>
            <div class="doc"><b>${trEsc(t.DOCUMENTO_INV)}</b><br>${trFecha(t.FECHA_CREA)}</div></div>
        <div class="datos">
            <div><b>Salida:</b> ${trEsc(t.ORIGEN_NOMBRE)}</div><div><b>Destino:</b> ${trEsc(t.DESTINO_NOMBRE)}</div>
            <div><b>Elaboró:</b> ${trEsc(t.USUARIO_NOMBRE || t.USUARIO)} · ${trFecha(t.FECHA_CREA)}</div><div><b>Referencia:</b> ${trEsc(t.REFERENCIA)}</div>
            ${t.NOTAS ? `<div style="grid-column: span 2"><b>Notas:</b> ${trEsc(t.NOTAS)}</div>` : ""}
        </div>
        <table><thead><tr><th>#</th><th>Item</th><th>Código de barra</th><th>Descripción</th><th>Fardos</th>${lista ? "<th>Pcs x fardo</th>" : ""}<th>Pcs</th>${hayRec ? "<th>Recibido</th>" : ""}<th>Observación</th></tr></thead><tbody>
        ${lineas.map((l, i) => `<tr><td class="n">${i + 1}</td><td>${trEsc(l.ITEM)}</td><td>${trEsc(l.ARTICULO)}</td><td>${trEsc(l.DESCRIPCION)}</td>
            <td class="n">${trEsc(l.FARDOS)}</td>${lista ? `<td class="n">${trPcsFardo(l.ARTICULO) ? trNum(trPcsFardo(l.ARTICULO)) : ""}</td>` : ""}<td class="n">${trNum(l.CANTIDAD)}</td>${hayRec ? `<td class="n">${trNum(l.CANT_RECIBIDA)}</td>` : ""}
            <td>${trEsc(l.OBSERVACION)}${l.OBS_RECIBE ? `<div class="o">Recibe: ${trEsc(l.OBS_RECIBE)}</div>` : ""}</td></tr>`).join("")}
        </tbody><tfoot><tr><td colspan="4">${lineas.length} artículo(s)${t.TOTAL_CAJAS != null ? ` · Cajas: ${t.TOTAL_CAJAS}` : ""}${t.TOTAL_BOLSAS != null ? ` · Bolsas: ${t.TOTAL_BOLSAS}` : ""}</td>
            <td class="n">${trNum(totFardos)}</td>${lista ? "<td></td>" : ""}<td class="n">${trNum(total)}</td>${hayRec ? `<td class="n">${trNum(lineas.reduce((s, l) => s + Number(l.CANT_RECIBIDA || 0), 0))}</td>` : ""}<td></td></tr></tfoot></table>
        <div class="firmas">
            <div><div class="linea">Entrega: ${trEsc(t.ENTREGA)}<br>${trFecha(t.FECHA_CREA)}</div></div>
            <div>${firma}<div class="linea">Recibe: ${trEsc(t.RECIBE)}${t.FECHA_RECIBE ? `<br>${trFecha(t.FECHA_RECIBE)}` : ""}</div></div>
            <div><div class="linea">Revisó: ${trEsc(t.REVISO)}${t.FECHA_REVISA ? `<br>${trFecha(t.FECHA_REVISA)}` : ""}</div></div>
        </div>
        ${t.NOTAS_RECIBE ? `<div class="pie"><b>Notas de recibido:</b> ${trEsc(t.NOTAS_RECIBE)}</div>` : ""}
    </body></html>`;
}

function trImprimir(formato) {
    if (!trDetalleActual) return;
    const viejo = document.getElementById("trIframeImp");
    if (viejo) viejo.remove();
    const iframe = document.createElement("iframe");
    iframe.id = "trIframeImp";
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(iframe);
    const d = iframe.contentWindow.document;
    d.open(); d.write(trHtmlComprobante(formato)); d.close();
    const imprimir = () => { try { iframe.contentWindow.focus(); iframe.contentWindow.print(); } catch (e) { alert("No se pudo imprimir: " + e.message); } };
    const img = d.querySelector("img");
    if (img && !img.complete) img.onload = imprimir; else setTimeout(imprimir, 150);
}

// ---------------------------------------------------------------- reporte por rango (un comprobante por hoja)
function trImprimirHtml(html) {
    const viejo = document.getElementById("trIframeImp");
    if (viejo) viejo.remove();
    const iframe = document.createElement("iframe");
    iframe.id = "trIframeImp";
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(iframe);
    const d = iframe.contentWindow.document;
    d.open(); d.write(html); d.close();
    const imgs = [...d.images].filter(i => !i.complete);
    Promise.all(imgs.map(i => new Promise(r => { i.onload = i.onerror = r; }))).then(() => setTimeout(() => {
        try { iframe.contentWindow.focus(); iframe.contentWindow.print(); } catch (e) { alert("No se pudo imprimir: " + e.message); }
    }, 150));
}
async function trReporteRango() {
    const formato = document.getElementById("trRepFormato").value;
    const btn = document.getElementById("trBtnReporte");
    const fi = document.getElementById("trFI").value, ff = document.getElementById("trFF").value;
    btn.disabled = true;
    const txt = btn.textContent;
    try {
        btn.textContent = "Buscando traslados…";
        const r = await trApi("LISTAR", { fi, ff, bodega: document.getElementById("trFiltroBodega").value });
        const docs = trFiltrarEstado(r.data).map(t => t.DOCUMENTO_INV).reverse(); // del más viejo al más nuevo
        if (!docs.length) { alert("No hay traslados con esos filtros."); return; }
        if (docs.length > 60 && !confirm(`Son ${docs.length} traslados. ¿Generar el reporte?`)) return;
        const dets = new Array(docs.length);
        let hechos = 0, sig = 0;
        const trabajador = async () => {
            while (sig < docs.length) {
                const i = sig++;
                const d = await trApi("DETALLE", { documento: docs[i] });
                if (d.data.length) dets[i] = { enc: d.data[0], lineas: d.lineas || [] };
                btn.textContent = `Cargando ${++hechos} de ${docs.length}…`;
            }
        };
        await Promise.all([1, 2, 3, 4].map(trabajador));
        const parser = new DOMParser();
        let estilo = "", cuerpos = [];
        dets.filter(Boolean).forEach(det => {
            const doc = parser.parseFromString(trHtmlComprobante(formato, det), "text/html");
            if (!estilo) estilo = doc.querySelector("style").textContent;
            cuerpos.push(`<div class="hoja">${doc.body.innerHTML}</div>`);
        });
        const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Traslados ${fi} al ${ff}</title><style>${estilo}
            .hoja { page-break-after: always; break-after: page; } .hoja:last-child { page-break-after: auto; break-after: auto; }
            </style></head><body>${cuerpos.join("")}</body></html>`;
        trImprimirHtml(html);
    } catch (e) {
        alert("No se pudo generar el reporte: " + e.message);
    } finally {
        btn.disabled = false; btn.textContent = txt;
    }
}

// ---------------------------------------------------------------- comprobante (imagen para WhatsApp)
async function trImagenComprobante() {
    const { enc: t, lineas } = trDetalleActual;
    const hayRec = lineas.some(l => l.CANT_RECIBIDA !== null && l.CANT_RECIBIDA !== undefined && Number(l.CANT_RECIBIDA) !== Number(l.CANTIDAD));
    const W = 720, M = 28, esc = 1;
    const c = document.createElement("canvas");
    const x = c.getContext("2d");
    const firma = t.FIRMA ? await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = t.FIRMA; }) : null;

    // Ajuste de texto en varias líneas
    const partir = (texto, ancho, fuente) => {
        x.font = fuente;
        const palabras = String(texto || "").split(/\s+/); const res = []; let act = "";
        palabras.forEach(p => { const prueba = act ? act + " " + p : p; if (x.measureText(prueba).width > ancho && act) { res.push(act); act = p; } else act = prueba; });
        if (act) res.push(act);
        return res.length ? res : [""];
    };
    const colPcs = W - M - (hayRec ? 150 : 70), colRec = W - M - 70, anchoDesc = colPcs - M - 12;
    // Calcular alto
    let alto = 256 + (t.ENTREGA ? 26 : 0) + (t.FECHA_REVISA ? 26 : 0) + 60;
    const bloques = lineas.map(l => {
        const t1 = partir(`${l.ITEM || l.ARTICULO} ${l.DESCRIPCION || ""}${trTextoFardo(l, trEsLista(t.TIPO)) ? ` (${trTextoFardo(l, trEsLista(t.TIPO))})` : ""}`, anchoDesc, "20px Arial");
        const t2 = [l.OBSERVACION, l.OBS_RECIBE ? "Recibe: " + l.OBS_RECIBE : ""].filter(Boolean).flatMap(o => partir(o, anchoDesc, "italic 17px Arial"));
        alto += t1.length * 24 + t2.length * 21 + 10;
        return { l, t1, t2 };
    });
    alto += 120 + (t.ESTADO === "R" ? 60 + (firma ? 170 : 0) : 40);
    c.width = W * esc; c.height = alto * esc;
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, alto);
    x.fillStyle = "#000"; x.textBaseline = "top";

    let y = M;
    x.font = "bold 22px Arial"; x.textAlign = "center"; x.fillText("FUNNY TOYS", W / 2, y); y += 30;
    x.font = "bold 30px Arial"; x.fillText((t.TIPO || "Traslado").toUpperCase(), W / 2, y); y += 38;
    x.font = "22px Arial"; x.fillText(`${t.DOCUMENTO_INV} · ${trFecha(t.FECHA_CREA)}`, W / 2, y); y += 36;
    x.textAlign = "left";
    const dato = (et, val) => { x.font = "bold 20px Arial"; x.fillText(et, M, y); const w = x.measureText(et + " ").width; x.font = "20px Arial"; x.fillText(val || "", M + w, y); y += 26; };
    dato("Salida:", t.ORIGEN_NOMBRE); dato("Destino:", t.DESTINO_NOMBRE);
    if (t.ENTREGA) dato("Entrega:", t.ENTREGA);
    dato("Elaboró:", `${t.USUARIO_NOMBRE || t.USUARIO} ${trFecha(t.FECHA_CREA)}`);
    if (t.FECHA_REVISA) dato("Revisó:", `${t.REVISO} ${trFecha(t.FECHA_REVISA)}`);
    y += 6; x.fillRect(M, y, W - 2 * M, 2); y += 10;
    x.font = "bold 20px Arial"; x.fillText("Artículo", M, y);
    x.textAlign = "right"; x.fillText("Pcs", colPcs + 60, y); if (hayRec) x.fillText("Rec.", colRec + 60, y); x.textAlign = "left";
    y += 28;
    bloques.forEach(({ l, t1, t2 }) => {
        const dif = hayRec && Number(l.CANT_RECIBIDA) !== Number(l.CANTIDAD);
        const y0 = y;
        x.font = "20px Arial"; t1.forEach(s => { x.fillText(s, M, y); y += 24; });
        x.font = "italic 17px Arial"; x.fillStyle = "#444"; t2.forEach(s => { x.fillText(s, M + 10, y); y += 21; }); x.fillStyle = "#000";
        x.font = "bold 20px Arial"; x.textAlign = "right";
        x.fillText(trNum(l.CANTIDAD), colPcs + 60, y0);
        if (hayRec) { x.fillStyle = dif ? "#c00" : "#000"; x.fillText(trNum(l.CANT_RECIBIDA), colRec + 60, y0); x.fillStyle = "#000"; }
        x.textAlign = "left";
        y += 4; x.fillStyle = "#ccc"; x.fillRect(M, y, W - 2 * M, 1); x.fillStyle = "#000"; y += 6;
    });
    const total = lineas.reduce((s, l) => s + Number(l.CANTIDAD || 0), 0);
    x.font = "bold 22px Arial"; x.fillText(`${lineas.length} artículo(s) · ${trNum(trSumaFardos(lineas, "FARDOS"))} fardos`, M, y);
    x.textAlign = "right"; x.fillText(trNum(total), colPcs + 60, y); x.textAlign = "left"; y += 32;
    const extras = [t.TOTAL_CAJAS != null ? `Cajas: ${t.TOTAL_CAJAS}` : "", t.TOTAL_BOLSAS != null ? `Bolsas: ${t.TOTAL_BOLSAS}` : ""].filter(Boolean).join("   ");
    if (extras) { x.font = "20px Arial"; x.fillText(extras, M, y); y += 28; }
    if (t.ESTADO === "R") {
        y += 6; x.font = "bold 20px Arial"; x.fillText(`Recibido por: ${t.RECIBE || ""}`, M, y); y += 26;
        x.font = "18px Arial"; x.fillText(trFecha(t.FECHA_RECIBE), M, y); y += 26;
        if (firma) { const fw = 320, fh = Math.round(fw * firma.height / firma.width); x.drawImage(firma, M, y, fw, fh); y += fh + 6; }
    } else {
        x.font = "bold 20px Arial"; x.fillStyle = "#b36b00"; x.fillText("Pendiente de recibir", M, y); x.fillStyle = "#000";
    }
    return new Promise(res => c.toBlob(res, "image/png"));
}

async function trCompartirWhatsapp() {
    if (!trDetalleActual) return;
    const t = trDetalleActual.enc;
    const texto = `${t.TIPO || "Traslado"} ${t.DOCUMENTO_INV}\n${t.ORIGEN_NOMBRE} → ${t.DESTINO_NOMBRE}\n` +
        `${trDetalleActual.lineas.length} artículo(s), ${trNum(trDetalleActual.lineas.reduce((s, l) => s + Number(l.CANTIDAD || 0), 0))} pcs` +
        (t.ESTADO === "R" ? `\nRecibido por ${t.RECIBE} ${trFecha(t.FECHA_RECIBE)}` : "\nPendiente de recibir");
    try {
        const blob = await trImagenComprobante();
        const archivo = new File([blob], `${t.DOCUMENTO_INV}.png`, { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
            await navigator.share({ files: [archivo], title: t.DOCUMENTO_INV, text: texto });
            return;
        }
        // Sin compartir archivos (computadora): descargar la imagen y abrir WhatsApp con el texto
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = archivo.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        window.open("https://wa.me/?text=" + encodeURIComponent(texto + "\n(imagen descargada, adjúntela)"), "_blank");
    } catch (e) {
        if (e && e.name === "AbortError") return; // el usuario canceló
        alert("No se pudo compartir: " + e.message);
    }
}

// ---------------------------------------------------------------- eventos
document.addEventListener("DOMContentLoaded", () => {
    if (!document.getElementById("traslados")) return;
    trFirma.iniciar();
    document.getElementById("trTabNuevo").addEventListener("click", () => trMostrarVista("trVistaNuevo"));
    document.getElementById("trTabLista").addEventListener("click", trCargarLista);
    document.getElementById("trBtnFiltrar").addEventListener("click", trCargarLista);
    document.getElementById("trFiltroEstado").addEventListener("change", trCargarLista);
    document.getElementById("trBtnReporte").addEventListener("click", trReporteRango);
    document.getElementById("trBtnScan").addEventListener("click", trIniciarScan);
    document.getElementById("trBtnStop").addEventListener("click", trDetenerScan);
    document.getElementById("trBtnBuscar").addEventListener("click", trBuscarNombre);
    document.getElementById("trBtnAgregar").addEventListener("click", trAgregarLinea);
    document.getElementById("trBtnGuardar").addEventListener("click", trGuardar);
    document.getElementById("trBtnDescartar").addEventListener("click", trDescartar);
    document.getElementById("trBtnVolverLista").addEventListener("click", trCargarLista);
    document.getElementById("trBtnVolverDetalle").addEventListener("click", () => trMostrarVista("trVistaDetalle"));
    document.getElementById("trBtnLimpiarFirma").addEventListener("click", () => trFirma.limpiar());
    document.getElementById("trBtnConfirmarRec").addEventListener("click", trConfirmarRecibido);

    document.getElementById("trCodigo").addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); if (e.target.value.trim()) trBuscarNombre(); }
    });
    document.getElementById("trCodigo").addEventListener("input", () => { trProductoSel = null; document.getElementById("trProducto").textContent = ""; trActualizarFardos(); });
    document.getElementById("trCantidad").addEventListener("input", trActualizarFardos);
    document.getElementById("trCantidad").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); trAgregarLinea(); } });
    document.getElementById("trFardos").addEventListener("input", trActualizarPiezas);
    document.getElementById("trFardos").addEventListener("keydown", e => {
        if (e.key === "Enter" && trEsLista(document.getElementById("trTipo").value)) { e.preventDefault(); trAgregarLinea(); }
    });
    document.getElementById("trTipo").addEventListener("change", () => {
        trModoCaptura();
        if (trEsLista(document.getElementById("trTipo").value)) trActualizarPiezas(); else trActualizarFardos();
    });
    ["trTipo", "trOrigen", "trDestino", "trReferencia", "trEntrega", "trNotas"].forEach(id =>
        document.getElementById(id).addEventListener("change", trLeerEncabezado));
    ["trOrigen", "trDestino"].forEach(id => document.getElementById(id).addEventListener("change", () => trEvitarMismaBodega(id)));
    document.getElementById("trOrigen").addEventListener("change", () => {
        if (trProductoSel) trMostrarExistencia(trProductoSel.ARTICULO);
        trPintarLineas();
        if (window._trResultados && document.getElementById("trResultados").children.length)
            trExEnResultados(document.getElementById("trResultados"), window._trResultados, document.getElementById("trOrigen").value);
    });

    document.getElementById("trResultados").addEventListener("click", e => {
        const div = e.target.closest(".tr-resultado");
        if (div) trElegirProducto(window._trResultados[Number(div.dataset.i)]);
    });
    document.getElementById("trLineas").addEventListener("click", e => {
        const btn = e.target.closest(".tr-quitar");
        if (!btn) return;
        const i = Number(btn.dataset.i), l = trBorrador.lineas[i];
        if (!confirm(`¿Quitar ${l.item || l.articulo} (${trNum(l.cantidad)} pcs)?`)) return;
        trBorrador.lineas.splice(i, 1);
        trGuardarBorrador();
        trPintarLineas();
    });
    document.getElementById("trListado").addEventListener("click", e => {
        const card = e.target.closest(".tr-card");
        if (card) trAbrirDetalle(card.dataset.doc);
    });
    document.getElementById("trDetalle").addEventListener("input", trEdInput);
    document.getElementById("trDetalle").addEventListener("keydown", e => {
        if (e.key !== "Enter") return;
        if (e.target.id === "trEdCodigo") { e.preventDefault(); trEdSel = null; trEdBuscar(); }
        else if (e.target.id === "trEdCant") { e.preventDefault(); trEdAgregar(); }
    });
    document.getElementById("trDetalle").addEventListener("click", e => {
        if (e.target.closest("#trBtnEditar")) return trEmpezarEdicion();
        if (e.target.closest("#trEdGuardar")) return trEdGuardar();
        if (e.target.closest("#trEdCancelar")) { trEdicion = null; return trPintarDetalle(); }
        if (e.target.closest("#trEdBtnAgregar")) return trEdAgregar();
        const quitar = e.target.closest("[data-quitar]");
        if (quitar) return trEdQuitar(Number(quitar.dataset.quitar));
        const res = e.target.closest("[data-edres]");
        if (res) return trEdElegir(window._trEdResultados[Number(res.dataset.edres)]);
        if (e.target.closest("#trBtnRecibir")) return trAbrirRecibir();
        if (e.target.closest("#trBtnRevisar")) return trMarcarRevisado();
        if (e.target.closest("#trBtnWhatsapp")) return trCompartirWhatsapp();
        const imp = e.target.closest("[data-imp]");
        if (imp) trImprimir(imp.dataset.imp);
    });

    window._scanners = window._scanners || [];
    window._scanners.push(trDetenerScan);
    window.addEventListener("resize", () => { if (document.getElementById("trVistaRecibir").style.display === "block" && !trFirma.hayTrazo) trFirma.ajustar(); });
});
