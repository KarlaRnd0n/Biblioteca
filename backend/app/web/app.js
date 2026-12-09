// Biblioteca Inadaptados: front sin build ni frameworks.
// Solo usa lo que describe docs/contrato-api.md, con rutas relativas.

'use strict';

const POR_PAGINA = 10;
const CLAVE_TOKEN = 'biblioteca_token';
const CLAVE_CORREO = 'biblioteca_correo';

const estado = {
  autores: [],
  editoriales: [],
  pagina: 0,
  autor_filtro: '',
  pagina_panel: 0,
  libros_panel: [],
  editando_id: null,
  libro_a_borrar: null,
  vista: null,
};

let turno_catalogo = 0;
let turno_panel = 0;
let turno_detalle = 0;

const $ = (id) => document.getElementById(id);

// ---------- Llamadas a la API ----------

function token_guardado() {
  return sessionStorage.getItem(CLAVE_TOKEN);
}

// Devuelve { ok, status, datos }. Si la red falla, status es 0 y datos.detail explica el problema.
async function pedir(metodo, ruta, { json, formulario, con_token } = {}) {
  const opciones = { method: metodo, headers: {} };
  if (json !== undefined) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(json);
  }
  if (formulario) {
    opciones.body = new URLSearchParams(formulario); // application/x-www-form-urlencoded
  }
  if (con_token) {
    const token = token_guardado();
    if (token) opciones.headers['Authorization'] = 'Bearer ' + token;
  }
  let respuesta;
  try {
    respuesta = await fetch(ruta, opciones);
  } catch (error) {
    return { ok: false, status: 0, datos: { detail: 'No se pudo conectar con la API. Revisa que el servidor esté encendido.' } };
  }
  let datos = null;
  if (respuesta.status !== 204) {
    try { datos = await respuesta.json(); } catch (error) { datos = null; }
  }
  if (!respuesta.ok && (!datos || datos.detail === undefined)) {
    datos = { detail: 'La API respondió ' + respuesta.status + ' sin explicación.' };
  }
  return { ok: respuesta.ok, status: respuesta.status, datos };
}

// detail es texto en 400/401/404/409 y una lista de Pydantic en 422.
function texto_de_error(datos) {
  const detalle = datos && datos.detail;
  if (typeof detalle === 'string') return detalle;
  if (Array.isArray(detalle)) {
    return detalle.map((d) => {
      const campo = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : '';
      return (campo ? campo + ': ' : '') + limpiar_msg(d.msg);
    }).join(' · ');
  }
  return 'Ocurrió un error inesperado.';
}

function limpiar_msg(msg) {
  return String(msg || '').replace(/^Value error, /, '');
}

// Traduce el 422 de POST/PUT /libros a un mensaje junto a cada campo.
const CAMPO_DEL_FORMULARIO = { nombre: 'nombre', autor_id: 'autor', editorial_id: 'editorial' };
const FALTA_CAMPO = {
  nombre: 'Escribe el nombre del libro.',
  autor: 'Elige un autor de la lista.',
  editorial: 'Elige una editorial de la lista.',
};

function traducir_422(detalle, nombre_enviado) {
  const por_campo = {};
  const sueltos = [];
  (Array.isArray(detalle) ? detalle : []).forEach((d) => {
    const campo = CAMPO_DEL_FORMULARIO[d.loc && d.loc[1]];
    const msg = d.msg || '';
    if (!campo) { sueltos.push(limpiar_msg(msg)); return; }
    if (por_campo[campo]) return;
    if (d.type === 'missing') por_campo[campo] = FALTA_CAMPO[campo];
    else if (msg.includes('at least 1 character')) por_campo[campo] = FALTA_CAMPO.nombre;
    else if (msg.includes('at most 200')) por_campo[campo] = 'El nombre es muy largo: máximo 200 caracteres (lleva ' + nombre_enviado.length + ').';
    else if (msg.includes('greater than or equal to 1')) por_campo[campo] = FALTA_CAMPO.autor;
    else por_campo[campo] = limpiar_msg(msg); // p. ej. «El nombre no puede ser solo espacios»
  });
  return { por_campo, sueltos };
}

// ---------- Utilidades de pantalla ----------

function mostrar(elemento, visible) {
  elemento.hidden = !visible;
}

function poner_texto(elemento, texto) {
  elemento.textContent = texto || '';
  mostrar(elemento, !!texto);
}

function poner_error_campo(entrada, aviso, texto) {
  poner_texto(aviso, texto);
  if (texto) entrada.setAttribute('aria-invalid', 'true');
  else entrada.removeAttribute('aria-invalid');
}

function poner_alerta(caja, texto_el, texto) {
  texto_el.textContent = texto || '';
  mostrar(caja, !!texto);
}

function rellenar(id) {
  return String(id).padStart(3, '0');
}

function nombre_autor(id) {
  const autor = estado.autores.find((a) => a.id === id);
  return autor ? autor.nombre : '—';
}

function nombre_editorial(id) {
  const editorial = estado.editoriales.find((e) => e.id === id);
  return editorial ? editorial.nombre : '—';
}

function llenar_select(select, lista, primera) {
  const valor = select.value;
  select.replaceChildren(new Option(primera, ''));
  lista.forEach((e) => select.add(new Option(e.nombre, String(e.id))));
  select.value = lista.some((e) => String(e.id) === valor) ? valor : '';
}

function elemento(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== undefined) nodo.textContent = texto;
  return nodo;
}

function icono(d, tam = 14) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', tam);
  svg.setAttribute('height', tam);
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const trazo = document.createElementNS(ns, 'path');
  trazo.setAttribute('d', d);
  trazo.setAttribute('stroke', 'currentColor');
  trazo.setAttribute('stroke-width', '1.8');
  trazo.setAttribute('fill', 'none');
  trazo.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(trazo);
  return svg;
}

// ---------- Sesión ----------

function hay_sesion() {
  return !!token_guardado();
}

function actualizar_navegacion() {
  const con_sesion = hay_sesion();
  mostrar($('nav-panel'), con_sesion);
  mostrar($('nav-salir'), con_sesion);
  mostrar($('nav-login'), !con_sesion);
  const activo = { catalogo: 'nav-catalogo', detalle: 'nav-catalogo', panel: 'nav-panel' }[estado.vista];
  ['nav-catalogo', 'nav-panel'].forEach((id) => {
    if (id === activo) $(id).setAttribute('aria-current', 'page');
    else $(id).removeAttribute('aria-current');
  });
}

function cerrar_sesion_local() {
  sessionStorage.removeItem(CLAVE_TOKEN);
  sessionStorage.removeItem(CLAVE_CORREO);
}

// La API respondió 401 en una ruta 🔒: se vuelve a iniciar sesión con el aviso.
// El formulario del panel no se limpia, así que lo escrito se conserva.
function sesion_vencida(datos) {
  const correo = sessionStorage.getItem(CLAVE_CORREO) || '';
  cerrar_sesion_local();
  cerrar_dialogos();
  $('l-correo').value = $('l-correo').value || correo;
  $('login-aviso-detalle').textContent = texto_de_error(datos);
  mostrar($('login-aviso'), true);
  if (location.hash === '#/login') mostrar_vista();
  else location.hash = '#/login';
}

// ---------- Autores, editoriales y versión ----------

async function cargar_listas() {
  const [autores, editoriales] = await Promise.all([pedir('GET', '/autores'), pedir('GET', '/editoriales')]);
  const errores = [];
  if (autores.ok) estado.autores = autores.datos;
  else errores.push('Autores: ' + texto_de_error(autores.datos));
  if (editoriales.ok) estado.editoriales = editoriales.datos;
  else errores.push('Editoriales: ' + texto_de_error(editoriales.datos));

  llenar_select($('f-autor'), estado.autores, 'Todos los autores');
  $('f-autor').value = estado.autor_filtro;
  llenar_select($('b-autor'), estado.autores, 'Elige un autor');
  llenar_select($('b-editorial'), estado.editoriales, 'Elige una editorial');
  poner_texto($('e-listas'), errores.join(' · '));
}

async function cargar_version() {
  const respuesta = await pedir('GET', '/openapi.json');
  if (respuesta.ok && respuesta.datos && respuesta.datos.info) {
    $('pie-version').textContent = 'API v' + respuesta.datos.info.version;
  }
}

// ---------- Catálogo ----------

async function cargar_catalogo() {
  const turno = ++turno_catalogo;
  ['cat-error', 'cat-vacio', 'cat-vacio-autor', 'cat-fin', 'cat-lista'].forEach((id) => mostrar($(id), false));
  mostrar($('cat-cargando'), true);
  $('cat-anterior').disabled = true;
  $('cat-siguiente').disabled = true;
  const num = estado.pagina + 1;
  $('cat-rango').textContent = 'Página ' + num + ' · cargando…';
  $('cat-pag').textContent = 'pág. ' + num;
  const nombre_filtro = estado.autor_filtro ? nombre_autor(Number(estado.autor_filtro)) : '';
  $('cat-chip-nombre').textContent = nombre_filtro;
  mostrar($('cat-chip'), !!estado.autor_filtro);

  const parametros = new URLSearchParams({ skip: estado.pagina * POR_PAGINA, limit: POR_PAGINA });
  if (estado.autor_filtro) parametros.set('autor_id', estado.autor_filtro);
  const respuesta = await pedir('GET', '/libros?' + parametros);
  if (turno !== turno_catalogo) return; // llegó una petición más nueva

  mostrar($('cat-cargando'), false);
  if (!respuesta.ok) {
    poner_texto($('cat-error'), texto_de_error(respuesta.datos));
    $('cat-rango').textContent = 'Página ' + num;
    mostrar($('cat-paginacion'), false);
    return;
  }

  const libros = respuesta.datos;
  const n = libros.length;
  const vacio_total = n === 0 && estado.pagina === 0 && !estado.autor_filtro;
  const vacio_autor = n === 0 && estado.pagina === 0 && !!estado.autor_filtro;
  const fin = n === 0 && estado.pagina > 0;

  mostrar($('cat-vacio'), vacio_total);
  $('cat-vacio-autor-nombre').textContent = nombre_filtro;
  mostrar($('cat-vacio-autor'), vacio_autor);
  $('cat-fin-autor').textContent = estado.autor_filtro ? ' para ' + nombre_filtro : '';
  $('cat-fin-pagina').textContent = Math.max(1, estado.pagina);
  mostrar($('cat-fin'), fin);
  mostrar($('cat-paginacion'), !vacio_total && !vacio_autor);

  $('cat-lista').replaceChildren(...libros.map((libro) => {
    const boton = elemento('button', 'tarjeta-libro');
    boton.type = 'button';
    boton.addEventListener('click', () => { location.hash = '#/libros/' + libro.id; });
    boton.append(
      elemento('span', 'tarjeta-id', '#' + rellenar(libro.id)),
      elemento('span', 'tarjeta-nombre', libro.nombre),
      elemento('span', 'tarjeta-autor', nombre_autor(libro.autor_id)),
      elemento('span', 'tarjeta-editorial', nombre_editorial(libro.editorial_id)),
    );
    const renglon = elemento('li');
    renglon.appendChild(boton);
    return renglon;
  }));
  mostrar($('cat-lista'), n > 0);

  const desde = estado.pagina * POR_PAGINA + 1;
  $('cat-rango').textContent = 'Página ' + num + ' · ' + (n ? 'libros ' + desde + '–' + (desde + n - 1) : 'sin libros');
  $('cat-anterior').disabled = estado.pagina === 0;
  $('cat-siguiente').disabled = n < POR_PAGINA;
}

function cambiar_filtro(valor) {
  estado.autor_filtro = valor;
  $('f-autor').value = valor;
  estado.pagina = 0;
  cargar_catalogo();
}

// ---------- Detalle ----------

async function cargar_detalle(libro_id) {
  const turno = ++turno_detalle;
  ['det-ok', 'det-404', 'det-error'].forEach((id) => mostrar($(id), false));
  mostrar($('det-cargando'), true);
  const respuesta = await pedir('GET', '/libros/' + encodeURIComponent(libro_id));
  if (turno !== turno_detalle) return;
  mostrar($('det-cargando'), false);

  if (respuesta.status === 404) {
    $('det-404-id').textContent = libro_id;
    $('det-404-detalle').textContent = texto_de_error(respuesta.datos);
    mostrar($('det-404'), true);
    return;
  }
  if (!respuesta.ok) {
    poner_texto($('det-error'), texto_de_error(respuesta.datos));
    return;
  }

  const libro = respuesta.datos;
  const autor = nombre_autor(libro.autor_id);
  $('det-id-txt').textContent = rellenar(libro.id);
  $('det-nombre').textContent = libro.nombre;
  $('det-autor').textContent = autor;
  $('det-editorial').textContent = nombre_editorial(libro.editorial_id);
  $('det-id').textContent = libro.id;
  $('det-otros-autor').textContent = autor;
  ['det-otros', 'det-sin-otros', 'det-otros-error'].forEach((id) => mostrar($(id), false));
  mostrar($('det-ok'), true);

  // «Más de este autor»: GET /libros?autor_id=… (pide uno más porque el propio libro sale en la lista)
  const otros = await pedir('GET', '/libros?' + new URLSearchParams({ autor_id: libro.autor_id, limit: POR_PAGINA + 1 }));
  if (turno !== turno_detalle) return;
  if (!otros.ok) {
    poner_texto($('det-otros-error'), texto_de_error(otros.datos));
    return;
  }
  const lista = otros.datos.filter((x) => x.id !== libro.id).slice(0, POR_PAGINA);
  $('det-otros').replaceChildren(...lista.map((x) => {
    const boton = elemento('button', '', x.nombre);
    boton.type = 'button';
    boton.addEventListener('click', () => { location.hash = '#/libros/' + x.id; });
    const renglon = elemento('li');
    renglon.appendChild(boton);
    return renglon;
  }));
  mostrar($('det-otros'), lista.length > 0);
  mostrar($('det-sin-otros'), lista.length === 0);
}

// ---------- Iniciar sesión ----------

function limpiar_login() {
  poner_alerta($('login-error'), $('login-error-texto'), '');
  poner_error_campo($('l-correo'), $('l-correo-err'), '');
  poner_error_campo($('l-pass'), $('l-pass-err'), '');
}

async function iniciar_sesion(evento) {
  evento.preventDefault();
  limpiar_login();
  const correo = $('l-correo').value.trim();
  const contrasena = $('l-pass').value;

  let falta = false;
  if (!correo) { poner_error_campo($('l-correo'), $('l-correo-err'), 'Escribe tu correo.'); falta = true; }
  if (!contrasena) { poner_error_campo($('l-pass'), $('l-pass-err'), 'Escribe tu contraseña.'); falta = true; }
  if (falta) return;

  $('login-entrar').disabled = true;
  const respuesta = await pedir('POST', '/login', { formulario: { username: correo, password: contrasena } });
  $('login-entrar').disabled = false;

  if (!respuesta.ok) {
    $('l-pass').value = '';
    poner_alerta($('login-error'), $('login-error-texto'), texto_de_error(respuesta.datos));
    return;
  }
  sessionStorage.setItem(CLAVE_TOKEN, respuesta.datos.access_token);
  sessionStorage.setItem(CLAVE_CORREO, correo);
  $('l-pass').value = '';
  mostrar($('login-aviso'), false);
  location.hash = '#/panel';
}

// ---------- Panel ----------

async function cargar_panel() {
  const turno = ++turno_panel;
  poner_texto($('panel-error'), '');
  $('panel-anterior').disabled = true;
  $('panel-siguiente').disabled = true;
  $('panel-pag').textContent = 'pág. ' + (estado.pagina_panel + 1);
  const parametros = new URLSearchParams({ skip: estado.pagina_panel * POR_PAGINA, limit: POR_PAGINA });
  const respuesta = await pedir('GET', '/libros?' + parametros);
  if (turno !== turno_panel) return;

  if (!respuesta.ok) {
    estado.libros_panel = [];
    mostrar($('panel-tabla'), false);
    mostrar($('panel-vacio'), false);
    $('panel-rango').textContent = '';
    poner_texto($('panel-error'), texto_de_error(respuesta.datos));
    return;
  }
  estado.libros_panel = respuesta.datos;
  pintar_tabla();
  const n = estado.libros_panel.length;
  const desde = estado.pagina_panel * POR_PAGINA + 1;
  $('panel-rango').textContent = n ? 'libros ' + desde + '–' + (desde + n - 1) : 'sin libros';
  $('panel-anterior').disabled = estado.pagina_panel === 0;
  $('panel-siguiente').disabled = n < POR_PAGINA;
}

function pintar_tabla() {
  const filas = estado.libros_panel.map((libro) => {
    const fila = elemento('tr');
    if (libro.id === estado.editando_id) fila.className = 'seleccionada';
    fila.append(
      elemento('td', '', rellenar(libro.id)),
      elemento('td', '', libro.nombre),
      elemento('td', '', nombre_autor(libro.autor_id)),
      elemento('td', '', nombre_editorial(libro.editorial_id)),
    );
    const editar = elemento('button', 'accion');
    editar.type = 'button';
    editar.setAttribute('aria-label', 'Editar ' + libro.nombre);
    editar.append(icono('M3 13l1-4 7-7 3 3-7 7z'), 'Editar');
    editar.addEventListener('click', () => abrir_formulario(libro));
    const baja = elemento('button', 'accion accion-baja');
    baja.type = 'button';
    baja.setAttribute('aria-label', 'Dar de baja ' + libro.nombre);
    baja.append(icono('M3 4h10M6 4V2.5h4V4M4.5 4l.7 9.5h5.6l.7-9.5'), 'Dar de baja');
    baja.addEventListener('click', () => abrir_confirmacion(libro));
    const acciones = elemento('div', 'acciones');
    acciones.append(editar, baja);
    const celda = elemento('td');
    celda.appendChild(acciones);
    fila.appendChild(celda);
    return fila;
  });
  $('panel-filas').replaceChildren(...filas);
  mostrar($('panel-tabla'), filas.length > 0);
  mostrar($('panel-vacio'), filas.length === 0);
}

function avisar_ok(texto) {
  poner_alerta($('panel-ok'), $('panel-ok-texto'), texto);
}

function actualizar_contador() {
  const largo = $('b-nombre').value.length;
  $('b-contador').textContent = largo + '/200';
  $('b-contador').classList.toggle('excedido', largo > 200);
}

function limpiar_errores_formulario() {
  poner_alerta($('form-error'), $('form-error-texto'), '');
  poner_error_campo($('b-nombre'), $('b-nombre-err'), '');
  mostrar($('b-nombre-ayuda'), true);
  poner_error_campo($('b-autor'), $('b-autor-err'), '');
  poner_error_campo($('b-editorial'), $('b-editorial-err'), '');
}

function abrir_formulario(libro) {
  estado.editando_id = libro ? libro.id : null;
  limpiar_errores_formulario();
  avisar_ok('');
  $('b-nombre').value = libro ? libro.nombre : '';
  $('b-autor').value = libro ? String(libro.autor_id) : '';
  $('b-editorial').value = libro ? String(libro.editorial_id) : '';
  actualizar_contador();
  $('form-etiqueta').textContent = libro ? 'EDITANDO #' + rellenar(libro.id) : 'NUEVO LIBRO';
  $('t-form').textContent = libro ? 'Editar libro' : 'Dar de alta un libro';
  $('form-guardar').textContent = libro ? 'Guardar cambios' : 'Dar de alta';
  mostrar($('form-cancelar'), !!libro);
  pintar_tabla();
  if (libro || estado.vista === 'panel') {
    $('form-libro').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    $('b-nombre').focus({ preventScroll: true });
  }
}

async function guardar_libro(evento) {
  evento.preventDefault();
  limpiar_errores_formulario();
  avisar_ok('');

  // Los campos vacíos no se mandan: la API responde 422 «Field required» y se muestra junto al campo.
  const cuerpo = { nombre: $('b-nombre').value };
  if ($('b-autor').value) cuerpo.autor_id = Number($('b-autor').value);
  if ($('b-editorial').value) cuerpo.editorial_id = Number($('b-editorial').value);

  const editando = estado.editando_id;
  $('form-guardar').disabled = true;
  const respuesta = editando === null
    ? await pedir('POST', '/libros', { json: cuerpo, con_token: true })
    : await pedir('PUT', '/libros/' + editando, { json: cuerpo, con_token: true });
  $('form-guardar').disabled = false;

  if (respuesta.ok) {
    const libro = respuesta.datos;
    abrir_formulario(null);
    avisar_ok(editando === null
      ? 'Se dio de alta «' + libro.nombre + '» con el id ' + libro.id + '.'
      : 'Se guardaron los cambios de «' + libro.nombre + '».');
    cargar_panel();
    return;
  }
  if (respuesta.status === 401) { sesion_vencida(respuesta.datos); return; }

  if (respuesta.status === 422 && Array.isArray(respuesta.datos.detail)) {
    const { por_campo, sueltos } = traducir_422(respuesta.datos.detail, cuerpo.nombre);
    poner_error_campo($('b-nombre'), $('b-nombre-err'), por_campo.nombre);
    mostrar($('b-nombre-ayuda'), !por_campo.nombre);
    poner_error_campo($('b-autor'), $('b-autor-err'), por_campo.autor);
    poner_error_campo($('b-editorial'), $('b-editorial-err'), por_campo.editorial);
    if (sueltos.length) poner_alerta($('form-error'), $('form-error-texto'), sueltos.join(' '));
    return;
  }

  const detalle = texto_de_error(respuesta.datos);
  if (respuesta.status === 400) {
    // El texto exacto viene del contrato: «No existe un autor…» o «No existe una editorial…».
    if (detalle.startsWith('No existe una editorial')) {
      await cargar_listas();
      $('b-editorial').value = '';
      poner_error_campo($('b-editorial'), $('b-editorial-err'), detalle + '. Actualizamos la lista: elige otra.');
      return;
    }
    if (detalle.startsWith('No existe un autor')) {
      await cargar_listas();
      $('b-autor').value = '';
      poner_error_campo($('b-autor'), $('b-autor-err'), detalle + '. Actualizamos la lista: elige otro.');
      return;
    }
  }
  poner_alerta($('form-error'), $('form-error-texto'), detalle);
}

// ---------- Dar de baja ----------

function abrir_confirmacion(libro) {
  estado.libro_a_borrar = libro;
  avisar_ok('');
  $('confirm-nombre').textContent = libro.nombre;
  $('confirm-meta').textContent = '#' + rellenar(libro.id) + ' · ' + nombre_autor(libro.autor_id);
  poner_texto($('confirm-error'), '');
  $('confirm-si').disabled = false;
  mostrar($('dlg-confirmar'), true);
  $('confirm-cancelar').focus();
}

function cerrar_dialogos() {
  mostrar($('dlg-confirmar'), false);
  mostrar($('dlg-409'), false);
  estado.libro_a_borrar = null;
}

async function confirmar_baja() {
  const libro = estado.libro_a_borrar;
  if (!libro) return;
  poner_texto($('confirm-error'), '');
  $('confirm-si').disabled = true;
  const respuesta = await pedir('DELETE', '/libros/' + libro.id, { con_token: true });
  $('confirm-si').disabled = false;

  if (respuesta.ok) {
    cerrar_dialogos();
    if (estado.editando_id === libro.id) abrir_formulario(null);
    avisar_ok('Se dio de baja «' + libro.nombre + '».');
    cargar_panel();
    return;
  }
  if (respuesta.status === 401) { sesion_vencida(respuesta.datos); return; }
  if (respuesta.status === 409) {
    mostrar($('dlg-confirmar'), false);
    $('conflicto-nombre').textContent = libro.nombre;
    $('conflicto-detalle').textContent = texto_de_error(respuesta.datos);
    mostrar($('dlg-409'), true);
    $('conflicto-ok').focus();
    return;
  }
  poner_texto($('confirm-error'), texto_de_error(respuesta.datos));
}

// ---------- Rutas (#/, #/libros/{id}, #/login, #/panel) ----------

function mostrar_vista() {
  const ruta = location.hash || '#/';
  let vista = 'catalogo';
  let libro_id = null;
  const coincidencia = ruta.match(/^#\/libros\/(.+)$/);
  if (coincidencia) { vista = 'detalle'; libro_id = decodeURIComponent(coincidencia[1]); }
  else if (ruta === '#/login') vista = 'login';
  else if (ruta === '#/panel') vista = 'panel';

  if (vista === 'panel' && !hay_sesion()) { location.replace('#/login'); return; }

  const vista_anterior = estado.vista;
  estado.vista = vista;
  ['catalogo', 'detalle', 'login', 'panel'].forEach((nombre) => mostrar($('vista-' + nombre), nombre === vista));
  actualizar_navegacion();
  cerrar_dialogos();
  window.scrollTo(0, 0);

  if (vista !== 'login') mostrar($('login-aviso'), false);
  if (vista === 'catalogo') cargar_catalogo();
  if (vista === 'detalle') cargar_detalle(libro_id);
  if (vista === 'login' && vista_anterior !== 'login') limpiar_login();
  if (vista === 'panel') {
    if (vista_anterior !== 'panel') avisar_ok('');
    cargar_panel();
  }
}

// ---------- Arranque ----------

function conectar_eventos() {
  document.querySelectorAll('[data-ir]').forEach((boton) => {
    boton.addEventListener('click', () => {
      const destino = boton.getAttribute('data-ir');
      if (location.hash === destino) mostrar_vista();
      else location.hash = destino;
    });
  });

  $('nav-salir').addEventListener('click', () => {
    cerrar_sesion_local();
    abrir_formulario(null);
    avisar_ok('');
    if (location.hash === '#/' || location.hash === '') mostrar_vista();
    else location.hash = '#/';
  });

  $('f-autor').addEventListener('change', (e) => cambiar_filtro(e.target.value));
  $('cat-chip').addEventListener('click', () => cambiar_filtro(''));
  $('cat-ver-todos').addEventListener('click', () => cambiar_filtro(''));
  const anterior = () => { if (estado.pagina > 0) { estado.pagina -= 1; cargar_catalogo(); } };
  $('cat-anterior').addEventListener('click', anterior);
  $('cat-fin-volver').addEventListener('click', anterior);
  $('cat-siguiente').addEventListener('click', () => { estado.pagina += 1; cargar_catalogo(); });

  $('form-login').addEventListener('submit', iniciar_sesion);
  $('l-correo').addEventListener('input', () => poner_error_campo($('l-correo'), $('l-correo-err'), ''));
  $('l-pass').addEventListener('input', () => poner_error_campo($('l-pass'), $('l-pass-err'), ''));

  $('panel-nuevo').addEventListener('click', () => abrir_formulario(null));
  $('form-cancelar').addEventListener('click', () => abrir_formulario(null));
  $('form-libro').addEventListener('submit', guardar_libro);
  $('panel-ok-cerrar').addEventListener('click', () => avisar_ok(''));
  $('b-nombre').addEventListener('input', () => {
    actualizar_contador();
    poner_error_campo($('b-nombre'), $('b-nombre-err'), '');
    mostrar($('b-nombre-ayuda'), true);
  });
  $('b-autor').addEventListener('change', () => poner_error_campo($('b-autor'), $('b-autor-err'), ''));
  $('b-editorial').addEventListener('change', () => poner_error_campo($('b-editorial'), $('b-editorial-err'), ''));
  $('panel-anterior').addEventListener('click', () => { if (estado.pagina_panel > 0) { estado.pagina_panel -= 1; cargar_panel(); } });
  $('panel-siguiente').addEventListener('click', () => { estado.pagina_panel += 1; cargar_panel(); });

  $('confirm-cancelar').addEventListener('click', cerrar_dialogos);
  $('confirm-si').addEventListener('click', confirmar_baja);
  $('conflicto-ok').addEventListener('click', cerrar_dialogos);
  ['dlg-confirmar', 'dlg-409'].forEach((id) => {
    $(id).addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar_dialogos(); });
  });

  window.addEventListener('hashchange', mostrar_vista);
}

async function arrancar() {
  conectar_eventos();
  cargar_version();
  await cargar_listas(); // los nombres de autor y editorial se cruzan con estas listas
  mostrar_vista();
}

arrancar();
