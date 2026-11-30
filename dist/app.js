/* Canada's Clean Energy Build-Out · V2. Static, iframe-friendly and GitHub Pages-ready. */
(() => {
  "use strict";
  const BASE_YEAR = 2015;
  // 2026.0 is the end-of-2025 boundary, so final totals are exact.
  const LAST_T = 2026;
  const YEARS_SPAN = LAST_T - BASE_YEAR;
  const DURATION_S = 32;
  const COLOURS = ["#bd3d2f", "#35434d", "#278b76", "#c69332", "#7a61ad"];
  const CATEGORY_COUNT = COLOURS.length;
  // The final view deliberately includes southern Yukon and the Atlantic coast.
  const NATIONAL_BOUNDS = [[41.4, -141.8], [65.2, -51.0]];
  const NATIONAL_PADDING = {paddingTopLeft: [24, 85], paddingBottomRight: [28, 105]};
  const CAMERA_STOPS = [
    {at: 0.00, kind: "national", label: "Across Canada · The first additions"},
    {at: 0.12, kind: "place", center: [49.24, -123.08], zoom: 9, label: "Urban momentum · Metro Vancouver"},
    {at: 0.29, kind: "place", center: [52.39, -113.69], zoom: 7.5, label: "Beyond the cities · Rural Alberta"},
    {at: 0.46, kind: "place", center: [45.52, -73.63], zoom: 9, label: "Urban momentum · Greater Montréal"},
    {at: 0.63, kind: "place", center: [45.54, -65.48], zoom: 7.4, label: "Smaller communities · Atlantic Canada"},
    {at: 0.81, kind: "national", label: "Across Canada · One growing picture"}
  ];
  // These three markers are placeholders. Replace with verified places Jeremy visited.
  const FEATURED_PLACEHOLDERS = [
    {name: "Featured building · Calgary (placeholder)", center: [51.05, -114.07], kind: "High-performance building"},
    {name: "Featured building · Kootenays (placeholder)", center: [49.49, -117.29], kind: "Clean-energy home"},
    {name: "Featured building · Ottawa (placeholder)", center: [45.42, -75.70], kind: "Building retrofit"}
  ];

  const $ = (id) => document.getElementById(id);
  const number = (n) => Math.round(n).toLocaleString("en-CA");
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  // Internally 2015.0 is the beginning of 2015 and 2016.0 is the end of it.
  // The reader-facing slider instead uses complete calendar years 2015–2025.
  const shownYear = t => Math.min(2025, Math.max(2015, Math.ceil(t - 1)));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isEmbed = new URLSearchParams(location.search).get("embed") === "1";
  if (isEmbed) document.body.classList.add("embed");

  let map;
  let ctx;
  let canvas;
  let data = [];
  let cumulativeNation = [];
  let externalNational = null;
  let externalNationalHomes = null;
  let hasNationalPerformance = false;
  let hasHighPerformanceData = false;
  let hasRealSolarData = false;
  let featuredSites = FEATURED_PLACEHOLDERS;
  let sprites = [];
  let glowSprite;
  let time = BASE_YEAR;
  let playing = false;
  let guidedTour = true;
  let cameraStopIndex = 0;
  let featureLayer;
  let tileLayer;
  let boundaryCountry;
  let boundaryProvinces;
  let outsideCanadaMask;
  let cityLabels;
  let lastFrame = 0;
  let pendingRender = false;
  let mapReady = false;
  let lastPaint = 0;
  let lastUiPaint = 0;
  let lastClickedFsa = null;
  let tourFinishing = false;

  const visible = [true, true, true, true, true];
  const legendControls = ["showRetrofit", "showNew", "showHeat", "showSolar", "showPerformance"];

  // Deterministic icon positions and FSA pulse timing, independent of frame rate.
  function hash(input) {
    let result = 2166136261;
    for (let i = 0; i < input.length; i++) {
      result ^= input.charCodeAt(i);
      result = Math.imul(result, 16777619);
    }
    return (result >>> 0) / 4294967296;
  }

  function initMap(config={}) {
    if (!window.L) {
      $("mapStateText").textContent = "Map library could not load";
      return false;
    }
    map = L.map("map", {
      zoomControl: false,
      minZoom: 2,
      maxZoom: 13,
      preferCanvas: true,
      worldCopyJump: false,
      zoomSnap: 0.2,
      zoomDelta: 0.5
    });
    // GitHub Actions injects the public token at deployment; keep it out of source.
    // Use the published Canada_BuildOut_BaseMap style shared with Jeremy's other maps.
    const mapbox=typeof config.mapbox_style==="string" && typeof config.mapbox_token==="string" &&
      /^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/.test(config.mapbox_style) && config.mapbox_token.startsWith("pk.");
    if (mapbox) {
      const raster=`https://api.mapbox.com/styles/v1/${config.mapbox_style}/tiles/512/{z}/{x}/{y}@2x?access_token=${encodeURIComponent(config.mapbox_token)}`;
      tileLayer=L.tileLayer(raster,{tileSize:512,zoomOffset:-1,maxZoom:20,
        attribution:'&copy; Mapbox &copy; OpenStreetMap contributors'}).addTo(map);
      tileLayer._isMapbox=true;
    } else {
      tileLayer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom:18,className:"muted-basemap",
        attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
      }).addTo(map);
    }
    tileLayer.setOpacity(0);
    L.control.zoom({position: "bottomright"}).addTo(map);
    map.fitBounds(NATIONAL_BOUNDS, {...NATIONAL_PADDING, animate: false});

    canvas = $("symbols");
    ctx = canvas.getContext("2d", {alpha: true});
    sizeCanvas();
    const observe = new ResizeObserver(() => {
      map.invalidateSize();
      sizeCanvas();
      requestRender();
    });
    observe.observe($("map"));
    map.on("move zoom resize viewreset", requestRender);
    map.on("zoomend", updateBasemap);
    map.on("click", selectFsa);
    map.on("dragstart zoomstart", () => {
      // A manual map gesture takes precedence over camera automation.
      if (map._userGesture) guidedTour = false;
    });
    map.getContainer().addEventListener("pointerdown", () => { map._userGesture = true; }, {passive: true});
    window.addEventListener("pointerup", () => { map._userGesture = false; }, {passive: true});
    mapReady = true;
    prepareSprites();
    return true;
  }

  function addBoundaries(collection) {
    const vectorRenderer = L.svg({padding:0.6});
    boundaryCountry = L.geoJSON(collection,{
      filter: feature => feature.properties.layer === "country",
      interactive: false,
      renderer: vectorRenderer,
      style: {color:"#B8B8B8",weight:1.2,fillColor:"#fafaf7",fillOpacity:.96}
    }).addTo(map);
    boundaryProvinces = L.geoJSON(collection,{
      filter: feature => feature.properties.layer === "province",
      interactive: false,
      renderer: vectorRenderer,
      style: {color:"#B5B5B5",weight:.8,fillOpacity:0,opacity:.6}
    }).addTo(map);
    // The Mapbox tiles are raster images, so shade other countries with an
    // inverse Canada polygon. This matches the pale country mask on the EV map
    // without requiring a separate basemap or thousands of DOM elements.
    const countryFeature = collection.features.find(feature => feature.properties.layer === "country");
    if (countryFeature?.geometry?.type === "MultiPolygon") {
      const world = [[-180,-85],[180,-85],[180,85],[-180,85],[-180,-85]];
      const canadaRings = countryFeature.geometry.coordinates.map(polygon => polygon[0]);
      outsideCanadaMask = L.geoJSON({type:"Feature",geometry:{type:"Polygon",coordinates:[world,...canadaRings]}}, {
        interactive:false,
        renderer:vectorRenderer,
        style:{stroke:false,fillColor:"#ffffff",fillOpacity:.58,fillRule:"evenodd"}
      }).addTo(map);
    }
    cityLabels = L.layerGroup().addTo(map);
    const cities = [
      [49.27,-123.12,"VANCOUVER"],[51.05,-114.07,"CALGARY"],[53.55,-113.49,"EDMONTON"],
      [49.90,-97.14,"WINNIPEG"],[43.68,-79.39,"TORONTO"],[45.52,-73.56,"MONTRÉAL"],
      [46.81,-71.22,"QUÉBEC"],[44.65,-63.58,"HALIFAX"],[45.42,-75.70,"OTTAWA"]
    ];
    for (const [lat,lon,name] of cities) {
      const icon = L.divIcon({className:"city-label",html:`<span>${name}</span>`,iconSize:[90,16],iconAnchor:[45,-9]});
      L.marker([lat,lon],{icon,interactive:false,keyboard:false}).addTo(cityLabels);
    }
    updateBasemap();
  }

  function updateBasemap() {
    if (!map) return;
    const local = map.getZoom() > 6;
    tileLayer?.setOpacity(tileLayer._isMapbox ? (local ? .96 : .7) : (local ? .92 : 0));
    boundaryCountry?.setStyle({fillOpacity:tileLayer?._isMapbox ? .10 : (local ? .04 : .96),weight:local ? 1.1 : 1.2});
    boundaryProvinces?.setStyle({opacity:local ? .20 : .6});
    if (cityLabels) {
      if ((local || tileLayer?._isMapbox) && map.hasLayer(cityLabels)) map.removeLayer(cityLabels);
      if (!local && !tileLayer?._isMapbox && !map.hasLayer(cityLabels)) cityLabels.addTo(map);
    }
  }

  function sizeCanvas() {
    if (!canvas || !ctx) return;
    const rect = $("map").getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function prepRecords(geojson) {
    const annualNation = Array.from({length: 11}, () => Array(CATEGORY_COUNT).fill(0));
    hasHighPerformanceData = Boolean(geojson.metadata?.types?.some(type => /performance/i.test(type)));
    hasRealSolarData = !geojson.metadata?.solar_warning && !geojson.metadata?.types?.some(type => /demo/i.test(type));
    if (hasRealSolarData) {
      document.querySelector("#showSolar").closest("label").querySelector(".demo-badge")?.remove();
      document.querySelector(".solar-counter .demo-badge")?.remove();
    }
    if (hasHighPerformanceData) document.querySelector("#showPerformance").closest("label").querySelector(".demo-badge")?.remove();
    data = geojson.features.map(feature => {
      const p = feature.properties;
      // A fifth category can arrive with the next analysis export; old records remain valid.
      const yearData = p.years.map(row => Array.from({length:CATEGORY_COUNT},(_,i) => Number(row[i]) || 0));
      const prefix = [Array(CATEGORY_COUNT).fill(0)];
      let firstActivity = 2026;
      for (let y = 0; y < 11; y++) {
        const previous = prefix[y];
        const next = yearData[y].map((v, type) => previous[type] + v);
        prefix.push(next);
        for (let type = 0; type < CATEGORY_COUNT; type++) annualNation[y][type] += yearData[y][type];
        if (firstActivity===2026 && yearData[y].some(v => v>0)) firstActivity=2015+y;
      }
      const key = hash(p.fsa);
      const iconAngles = Array.from({length:CATEGORY_COUNT}, (_,kind) =>
        Array.from({length:17}, (_,i) => {
          const angle = i*2.399963 + kind*1.72 + key*Math.PI*2;
          return [Math.cos(angle),Math.sin(angle)];
        }));
      return {
        fsa: p.fsa,
        name: p.name,
        province: p.province,
        lat: feature.geometry.coordinates[1],
        lon: feature.geometry.coordinates[0],
        yearData,
        prefix,
        firstActivity,
        iconAngles,
        seed: key,
        colorOffset: hash(p.fsa + "offset")
      };
    });
    cumulativeNation = [Array(CATEGORY_COUNT).fill(0)];
    for (let y = 0; y < 11; y++) {
      cumulativeNation.push(annualNation[y].map((v, i) => v + cumulativeNation[y][i]));
    }
    $("mapStateText").textContent = `${number(data.length)} postal areas mapped`;
    document.querySelector(".map-state .state-pulse").style.background = "#287f7a";
    addFeaturedPins();
    updateUI(true);
    requestRender();
    if (!reducedMotion) {
      // Let the initial map settle before the automatically playing sequence.
      window.setTimeout(() => startPlayback(), 1050);
    } else {
      setTime(LAST_T);
      $("mapStateText").textContent += " · Reduced motion";
    }
  }

  function cumulativeAt(prefix, years, t) {
    const relative = clamp(t - BASE_YEAR, 0, 11);
    const index = Math.min(10, Math.floor(relative));
    const fraction = relative - index;
    const result = prefix[index].map((v, typ) => v + years[index][typ] * fraction);
    return {values: result, index, fraction};
  }

  function nationAt(t) {
    const relative = clamp(t - BASE_YEAR, 0, 11);
    const index = Math.min(10, Math.floor(relative));
    const fraction = relative - index;
    const mapped = cumulativeNation[index].map((v, typ) => v + (cumulativeNation[index + 1][typ] - v) * fraction);
    if (!externalNational) return mapped;
    // National counters and geographically plotted EnerGuide records are distinct.
    const fromNational = externalNational[index].map((v,typ) => v + (externalNational[index+1][typ]-v)*fraction);
    for (let kind=0;kind<CATEGORY_COUNT;kind++) if (Number.isFinite(fromNational[kind])) mapped[kind]=fromNational[kind];
    return mapped;
  }

  function loadNationalData(payload) {
    if (!payload || !Array.isArray(payload.rows) || payload.rows.length!==11) return;
    const fields=["retrofit_homes","new_efficient_homes","heat_pumps_installed_national","rooftop_solar_installations_energuide","high_performance_residential_units"];
    const sorted=[...payload.rows].sort((a,b)=>Number(a.year)-Number(b.year));
    externalNational=[Array(CATEGORY_COUNT).fill(0)];
    const hasUnique=sorted.every(row=>row.unique_qualifying_homes!==null && row.unique_qualifying_homes!==undefined && Number.isFinite(Number(row.unique_qualifying_homes)));
    externalNationalHomes=hasUnique?[0]:null;
    for (let i=0;i<11;i++) {
      if (Number(sorted[i].year)!==2015+i) {externalNational=null;externalNationalHomes=null;return;}
      const previous=externalNational[i];
      externalNational.push(fields.map((field,kind)=>{
        const raw=sorted[i][field];
        return raw!==null && raw!==undefined && raw!=="" && Number.isFinite(Number(raw)) ?
          (Number.isFinite(previous[kind])?previous[kind]:0)+Number(raw) : NaN;
      }));
      if (hasUnique) externalNationalHomes.push(externalNationalHomes[i]+Number(sorted[i].unique_qualifying_homes));
    }
    hasNationalPerformance=Number.isFinite(externalNational[11][4]);
    document.querySelector(".counter-label span").textContent="2015–2025 · NATIONAL ANNUAL TOTALS";
    updateUI(true);
  }

  function uniqueHomesAt(t) {
    if (!externalNationalHomes?.length) return null;
    const relative=clamp(t-BASE_YEAR,0,11);
    const index=Math.min(10,Math.floor(relative));
    const fraction=relative-index;
    return externalNationalHomes[index]+(externalNationalHomes[index+1]-externalNationalHomes[index])*fraction;
  }

  function updateUI(force=false) {
    if (!data.length) return;
    const now=performance.now();
    if (!force && playing && now-lastUiPaint<90) return;
    lastUiPaint=now;
    const total = nationAt(time);
    $("counterHomes").textContent = number(uniqueHomesAt(time) ?? (total[0] + total[1]));
    $("counterBreakdown").innerHTML = `${number(total[0])} retrofits <span class="dotsep">·</span> ${number(total[1])} efficient new homes`;
    $("counterHeat").textContent = number(total[2]);
    $("counterSolar").textContent = number(total[3]);
    $("counterPerformance").textContent = hasNationalPerformance ? number(total[4]) : "—";
    $("currentYear").textContent = String(shownYear(time));
    const sliderYear = clamp(time - 1, 2015, 2025);
    $("yearSlider").value = String(sliderYear);
    $("yearSlider").title = `Drag to explore activity through ${shownYear(time)}`;
    $("yearSlider").style.background = `linear-gradient(to right,#278b76 ${(sliderYear - 2015) / 10 * 100}%,#d4d6d0 0)`;
    $("tourIndicator").textContent = guidedTour ? "GUIDED TOUR" : "FREE EXPLORE";
  }

  // Icons are rasterized ONCE. Every animation frame draws small cached images,
  // rather than rebuilding thousands of vector paths and shadows per frame.
  function prepareSprites() {
    const displayContext=ctx;
    for (let kind=0;kind<CATEGORY_COUNT;kind++) {
      const sprite=document.createElement("canvas");
      sprite.width=48;sprite.height=48;
      ctx=sprite.getContext("2d");
      drawIcon(kind,24,24,24,1);
      sprites.push(sprite);
      const src=sprite.toDataURL("image/png");
      document.querySelectorAll(`[data-icon="${kind}"]`).forEach(element => {element.src=src;});
    }
    ctx=displayContext;
    glowSprite=document.createElement("canvas");
    glowSprite.width=144;glowSprite.height=144;
    const g=glowSprite.getContext("2d");
    const gradient=g.createRadialGradient(72,72,3,72,72,70);
    gradient.addColorStop(0,"rgba(46,170,122,.65)");
    gradient.addColorStop(.20,"rgba(56,194,143,.29)");
    gradient.addColorStop(.58,"rgba(76,215,156,.09)");
    gradient.addColorStop(1,"rgba(76,215,156,0)");
    g.fillStyle=gradient;g.fillRect(0,0,144,144);
  }

  function drawIcon(kind, x, y, size, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    const radius = size * 0.74;
    ctx.fillStyle = "rgba(255,255,253,.88)";
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLOURS[kind];
    ctx.fillStyle = COLOURS[kind];
    ctx.lineWidth = Math.max(1.2, size * 0.145);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const s = size / 12;
    ctx.scale(s, s);
    if (kind === 0 || kind === 1) {
      // Simple roof and door; the diagonal tool stroke distinguishes retrofits.
      ctx.beginPath();
      ctx.moveTo(-4.9, -0.7);ctx.lineTo(0, -5);ctx.lineTo(4.9, -0.7);
      ctx.moveTo(-3.7, -1);ctx.lineTo(-3.7, 4.6);ctx.lineTo(3.7, 4.6);ctx.lineTo(3.7, -1);
      ctx.moveTo(-0.9, 4.5);ctx.lineTo(-0.9, 1.3);ctx.lineTo(1.1, 1.3);ctx.lineTo(1.1, 4.5);
      ctx.stroke();
      if (kind === 0) {
        ctx.strokeStyle = "#fff";ctx.lineWidth = 2.6;
        ctx.beginPath();ctx.moveTo(2.3,-3.0);ctx.lineTo(5,0.8);ctx.stroke();
        ctx.strokeStyle = COLOURS[0];ctx.lineWidth = 1.5;
        ctx.beginPath();ctx.moveTo(2.3,-3.0);ctx.lineTo(5,0.8);ctx.moveTo(1.1,-2.7);ctx.lineTo(3.3,-4.2);ctx.stroke();
      }
    } else if (kind === 2) {
      ctx.beginPath();ctx.arc(0,0,4.9,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.arc(0,0,1.1,0,Math.PI*2);ctx.fill();
      for (let i=0;i<3;i++){
        const angle=i*Math.PI*2/3;
        ctx.save();ctx.rotate(angle);
        ctx.beginPath();ctx.moveTo(0,-1.2);ctx.bezierCurveTo(3.3,-3.3,3.7,-5.1,1.7,-4.9);ctx.bezierCurveTo(.1,-4.3,-1,-2,0,-1.2);ctx.fill();
        ctx.restore();
      }
    } else if(kind === 3) {
      ctx.save();ctx.rotate(-0.17);
      ctx.strokeRect(-4.4,-3.3,8.8,6.6);
      ctx.beginPath();ctx.moveTo(-1.5,-3.2);ctx.lineTo(-1.5,3.1);ctx.moveTo(1.5,-3.2);ctx.lineTo(1.5,3.1);ctx.moveTo(-4.3,0);ctx.lineTo(4.3,0);ctx.stroke();
      ctx.restore();
    } else {
      // A high-performance building with a checkmark; identical in legend and map.
      ctx.beginPath();ctx.moveTo(-5,4.5);ctx.lineTo(-5,-3);ctx.lineTo(4,-3);ctx.lineTo(4,4.5);ctx.closePath();ctx.stroke();
      ctx.beginPath();ctx.moveTo(-2.6,-1);ctx.lineTo(-2.6,1.4);ctx.moveTo(.2,-1);ctx.lineTo(.2,1.4);ctx.stroke();
      ctx.save();ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(3,2.8,3.1,0,Math.PI*2);ctx.fill();ctx.restore();
      ctx.beginPath();ctx.moveTo(1.1,2.6);ctx.lineTo(2.6,4.1);ctx.lineTo(5.2,.7);ctx.stroke();
    }
    ctx.restore();
  }

  function drawFsaFlash(fsa, yearIndex, yearFraction, x, y, zoom) {
    const additions = fsa.yearData[yearIndex];
    if (additions.every(v => v === 0)) return;
    // One glow per active FSA per year, not one animation for each home.
    const moment = hash(`${fsa.fsa}-${yearIndex}-pulse`) * 0.79 + 0.04;
    const elapsed = yearFraction - moment;
    if (elapsed < 0 || elapsed > 0.16) return;
    const strength = Math.sin(elapsed / 0.16 * Math.PI);
    const radius = (zoom > 7 ? 44 : 23) + elapsed * (zoom > 7 ? 175 : 70);
    ctx.save();
    ctx.globalAlpha = strength*.87;
    ctx.drawImage(glowSprite,x-radius,y-radius,radius*2,radius*2);
    ctx.restore();
  }

  function render(now) {
    pendingRender = false;
    if (!mapReady || !ctx || !data.length) return;
    // A fixed ~30-fps paint budget keeps camera movement responsive as icons grow.
    if (playing && now-lastPaint<33) return;
    lastPaint=now;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    ctx.clearRect(0,0,width,height);
    const zoom = map.getZoom();
    const iconSize = zoom < 4 ? 14 : zoom < 6 ? 17 : zoom < 8 ? 20 : 24;
    const spread = zoom < 4 ? .65 : zoom < 6 ? .92 : zoom < 8 ? 1.32 : 1.65;
    const yearIndex = Math.min(10, Math.floor(clamp(time - BASE_YEAR, 0, 11)));
    const yearFraction = clamp(time - BASE_YEAR - yearIndex,0,1);
    const drawable = [];

    for (const fsa of data) {
      const point = map.latLngToContainerPoint([fsa.lat, fsa.lon]);
      if (point.x < -125 || point.x > width+125 || point.y < -125 || point.y > height+125) continue;
      const {values} = cumulativeAt(fsa.prefix, fsa.yearData, time);
      if (!values.some((v,i) => visible[i] && v >= .3)) continue;
      drawable.push({fsa, point, values});
    }
    // Transient green glows use a pre-rendered image and disappear at the final frame.
    if (playing) {
      for (const {fsa, point} of drawable) drawFsaFlash(fsa, yearIndex, yearFraction, point.x, point.y, zoom);
    }
    // Central dots anchor the FSA location; icon fans expand deterministically around it.
    // No DOM symbol markers or per-symbol Canvas path construction.
    for (const {fsa, point, values} of drawable) {
      for (let kind=0;kind<CATEGORY_COUNT;kind++) {
        if (!visible[kind] || values[kind] < .3) continue;
        const scale = kind===2 ? 24 : kind===3 ? 11 : kind===4 ? 4 : 28;
        const numberOfIcons = Math.min(17,Math.max(1,Math.ceil(Math.sqrt(values[kind]/scale))));
        for (let i=0;i<numberOfIcons;i++) {
          const radius = (i===0 ? 10+kind*2.5 : 16 + Math.sqrt(i)*9 + kind*2.5)*spread;
          const [dx,dy]=fsa.iconAngles[kind][i];
          const x = point.x + dx*radius;
          const y = point.y + dy*radius;
          ctx.drawImage(sprites[kind],x-iconSize/2,y-iconSize/2,iconSize,iconSize);
        }
      }
      ctx.beginPath();ctx.arc(point.x,point.y,zoom>=7?3.5:2.3,0,Math.PI*2);
      ctx.fillStyle="#253d36";ctx.fill();
      ctx.lineWidth=1.2;ctx.strokeStyle="rgba(255,255,255,.9)";ctx.stroke();
    }
    positionFeaturedPins();
  }

  function requestRender() {
    if (pendingRender) return;
    pendingRender = true;
    window.requestAnimationFrame(render);
  }

  function setTime(t) {
    time = clamp(t, BASE_YEAR, LAST_T);
    updateUI(!playing);
    updateFeaturedVisibility();
    requestRender();
  }

  function updateButtons() {
    $("playIcon").textContent = playing ? "Ⅱ" : "▶";
    $("playLabel").textContent = playing ? "Pause" : "Play";
    $("playPause").setAttribute("aria-label", playing ? "Pause animation" : "Play animation");
  }

  function stopPlayback() {
    playing = false;
    updateButtons();
    updateUI(true);
    updateFeaturedVisibility();
    requestRender();
  }

  function startPlayback() {
    if (!data.length) return;
    if (time >= LAST_T - .005) setTime(BASE_YEAR);
    playing = true;
    tourFinishing=false;
    closeMapCard();
    updateFeaturedVisibility();
    lastFrame = performance.now();
    updateButtons();
    window.requestAnimationFrame(animate);
  }

  function animate(now) {
    if (!playing) return;
    const delta = Math.min(0.08, Math.max(0,(now-lastFrame)/1000));
    lastFrame = now;
    const next = Math.min(LAST_T,time + delta * YEARS_SPAN / DURATION_S);
    setTime(next);
    if (guidedTour) applyCamera((time - BASE_YEAR) / YEARS_SPAN);
    if (time >= LAST_T) {
      tourFinishing=guidedTour;
      stopPlayback();
      if (guidedTour) flyToNational();
      $("sceneLabel").textContent = "2015–2025 · All across Canada";
      // Wait until the closing national camera shot has settled.
      window.setTimeout(() => {tourFinishing=false;updateFeaturedVisibility();}, 2800);
      return;
    }
    window.requestAnimationFrame(animate);
  }

  function flyToNational() {
    if (!map) return;
    map.flyToBounds(NATIONAL_BOUNDS,{duration:2.6,...NATIONAL_PADDING,easeLinearity:.23});
  }

  function applyCamera(position) {
    let target = 0;
    for (let i=0; i<CAMERA_STOPS.length;i++) if (position >= CAMERA_STOPS[i].at) target=i;
    if (target===cameraStopIndex) return;
    cameraStopIndex = target;
    const stop = CAMERA_STOPS[target];
    $("sceneLabel").textContent = stop.label;
    if (stop.kind === "national") flyToNational();
    else map.flyTo(stop.center,stop.zoom,{duration:2.9,easeLinearity:.25});
  }

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g,
    char=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"})[char]);

  function addFeaturedPins() {
    const overlay=$("featuredOverlay");
    overlay.replaceChildren();
    featureLayer=[];
    for (const [i,site] of featuredSites.entries()) {
      if (!Array.isArray(site.center) || site.center.length !== 2) continue;
      const button=document.createElement("button");
      button.type="button";button.className="featured-spot";
      button.setAttribute("aria-label",`View ${site.name}`);
      button.innerHTML='<span class="featured-pin" style="width:32px;height:32px">✦</span>';
      button.addEventListener("click",() => showFeaturedCard(site,button));
      overlay.appendChild(button);
      featureLayer.push({site,button});
    }
    updateFeaturedVisibility();
  }

  function positionFeaturedPins() {
    if (!featureLayer || !map) return;
    for (const {site,button} of featureLayer) {
      const point=map.latLngToContainerPoint(site.center);
      button.style.left=`${point.x}px`;button.style.top=`${point.y}px`;
      button.style.display=point.x < -20 || point.x > canvas.clientWidth+20 || point.y < -20 || point.y > canvas.clientHeight+20 ? "none" : "block";
    }
  }

  function updateFeaturedVisibility() {
    if (!featureLayer) return;
    const enabled=$("showFeatures").checked && !playing && !tourFinishing && time>=LAST_T-0.0001;
    $("featuredOverlay").style.display=enabled ? "block" : "none";
    if (enabled) positionFeaturedPins();
  }

  function closeMapCard() {$("mapInfoCard").hidden=true;lastClickedFsa=null;}

  function showCard(html,point) {
    const card=$("mapInfoCard");
    card.innerHTML=`<button class="close-card" type="button" aria-label="Close details">×</button>${html}`;
    card.hidden=false;
    const mapWidth=$("map").clientWidth,mapHeight=$("map").clientHeight;
    const width=Math.min(300,mapWidth-24);
    card.style.left=`${clamp(point.x+17,12,mapWidth-width-12)}px`;
    const desired=point.y>mapHeight*.56 ? point.y-310 : point.y+22;
    card.style.top=`${clamp(desired,135,Math.max(135,mapHeight-325))}px`;
    card.querySelector(".close-card").addEventListener("click",closeMapCard);
  }

  function showFeaturedCard(site,button) {
    const alt=site.photo ? `Photo of ${escapeHtml(site.name)}` : "Illustrated photo placeholder";
    const photo=site.photo ? escapeHtml(site.photo) : "./images/featured-photo-pending.svg";
    const link=site.story_url && /^https?:\/\//i.test(site.story_url) ? `<p><a href="${escapeHtml(site.story_url)}" target="_blank" rel="noopener noreferrer">Read building story ↗</a></p>` : "";
    const html=`<img class="featured-photo" src="${photo}" alt="${alt}"><h3>${escapeHtml(site.name)}</h3><p class="card-subtitle">${escapeHtml(site.kind || "Featured clean-energy building")}</p>${site.photo ? "" : '<p class="featured-pending">DEMO LOCATION · PHOTO PENDING</p>'}<p>${escapeHtml(site.description || "A curated building photo and story will be added after site verification.")}</p>${link}`;
    const rect=button.getBoundingClientRect(),mapRect=$("map").getBoundingClientRect();
    showCard(html,{x:rect.left-mapRect.left,y:rect.top-mapRect.top});
  }

  function selectFsa(e) {
    if (!data.length) return;
    const click = map.latLngToContainerPoint(e.latlng);
    let candidate;
    let bestDistance = map.getZoom() <= 5 ? 20 : 30;
    for (const record of data) {
      const point = map.latLngToContainerPoint([record.lat,record.lon]);
      const distance = Math.hypot(point.x-click.x,point.y-click.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        candidate = record;
      }
    }
    if (!candidate) return;
    lastClickedFsa=candidate.fsa;
    const value = cumulativeAt(candidate.prefix,candidate.yearData,time).values;
    const labels=["Retrofitted homes","New efficient homes","Heat pumps added",hasRealSolarData?"Rooftop solar installations":"Solar · DEMO","High-performance buildings"];
    const rows=value.map((n,i)=>n>=.5 ? `<div class="card-row"><span>${labels[i]}</span><strong>${number(n)}</strong></div>` : "").join("");
    const html=`<h3>${escapeHtml(candidate.fsa)} · ${escapeHtml(candidate.name)}</h3><p class="card-subtitle">${escapeHtml(candidate.province)} · Through ${shownYear(time)}</p>${rows || '<p>No recorded additions yet.</p>'}`;
    showCard(html,click);
  }

  function bindUI() {
    $("playPause").addEventListener("click", () => playing ? stopPlayback() : startPlayback());
    $("restart").addEventListener("click", () => {
      stopPlayback();
      tourFinishing=false;
      guidedTour = true;
      cameraStopIndex = 0;
      $("sceneLabel").textContent = CAMERA_STOPS[0].label;
      map.fitBounds(NATIONAL_BOUNDS,{animate:false,...NATIONAL_PADDING});
      setTime(BASE_YEAR);
      startPlayback();
    });
    $("yearSlider").addEventListener("input", e => {
      // Capture the user's chosen position BEFORE stopPlayback updates the UI.
      // Otherwise the current animation frame overwrites the dragged value.
      const selectedTime = Number(e.currentTarget.value) + 1;
      stopPlayback();
      guidedTour = false;
      $("sceneLabel").textContent = "Explore any year and place";
      setTime(selectedTime);
    });
    $("resetView").addEventListener("click", () => {
      guidedTour = false;
      $("sceneLabel").textContent = "All Canada · Free explore";
      flyToNational();
      updateUI();
    });
    legendControls.forEach((id,index) => {
      $(id).addEventListener("change",e => {visible[index]=e.target.checked;requestRender();});
    });
    $("showFeatures").addEventListener("change", e => {
      updateFeaturedVisibility();
    });
    $("copyEmbed").addEventListener("click", async () => {
      const url = new URL(location.href);
      url.search = "?embed=1";
      const code = `<iframe src="${url.href}" title="Canada's buildings build-out" style="width:100%;height:680px;border:0" loading="lazy" allowfullscreen></iframe>`;
      try {
        await navigator.clipboard.writeText(code);
        $("copyEmbed").querySelector("span").textContent="Copied embed code";
        window.setTimeout(() => {$("copyEmbed").querySelector("span").textContent="Copy embed code";},2400);
      } catch {
        window.prompt("Copy this embed code:",code);
      }
    });
    updateButtons();
  }

  async function boot() {
    bindUI();
    try {
      let config={};
      // This tiny file carries the deployment-injected basemap setting. Avoid
      // a stale GitHub Pages CDN copy after a new release; large FSA data stay cached.
      const cfg=await fetch(`./data/map-config.json?load=${Date.now()}`,{cache:"no-store"});
      if (cfg.ok) config=await cfg.json();
      if (!initMap(config)) return;
      // Distinct data releases get distinct URLs for efficient immutable caching.
      const versioned = path => config.data_version ?
        `${path}${path.includes("?") ? "&" : "?"}v=${encodeURIComponent(config.data_version)}` : path;
      const [geoResponse,boundaryResponse,nationalResponse,featuredResponse] = await Promise.all([
        fetch(versioned(config.fsa_data || "./data/fsa-events.geojson")),
        fetch(config.boundaries || "./data/canada-boundaries.geojson"),
        config.national_data ? fetch(versioned(config.national_data)) : Promise.resolve(null),
        config.featured_sites ? fetch(versioned(config.featured_sites)) : Promise.resolve(null)
      ]);
      if (!geoResponse.ok) throw new Error(`Data HTTP ${geoResponse.status}`);
      if (!boundaryResponse.ok) throw new Error(`Boundaries HTTP ${boundaryResponse.status}`);
      if (featuredResponse?.ok) {
        const raw=await featuredResponse.json();
        const sites=Array.isArray(raw) ? raw : raw.sites;
        if (Array.isArray(sites) && sites.length) {
          featuredSites=sites.map(site=>({...site,
            center:site.center || [Number(site.latitude),Number(site.longitude)],
            name:site.name || site.site_name,
            photo:site.photo || site.photo_url
          }));
          document.querySelector("#showFeatures").closest("label").querySelector(".demo-badge")?.remove();
        }
      }
      addBoundaries(await boundaryResponse.json());
      prepRecords(await geoResponse.json());
      if (nationalResponse?.ok) loadNationalData(await nationalResponse.json());
    } catch (error) {
      $("mapStateText").textContent = `Could not load aggregated FSA data: ${error.message}`;
      tileLayer?.setOpacity(.9);
      console.error("Map data load error",error);
    }
  }
  window.addEventListener("DOMContentLoaded",boot);
})();
