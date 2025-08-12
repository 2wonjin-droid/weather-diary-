
import React, { useEffect, useRef, useState } from "react";

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const todayStr = formatDate(new Date());

export default function App() {
  const [date, setDate] = useState(todayStr);
  const [lat, setLat] = useState(37.5665);
  const [lon, setLon] = useState(126.9780);
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState(() => {
    try { return JSON.parse(localStorage.getItem("wd_entries") || "[]"); }
    catch { return []; }
  });

  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const drawing = useRef(false);
  const last = useRef({x:0, y:0});
  const [brushSize, setBrushSize] = useState(4);

  useEffect(() => {
    const c = canvasRef.current;
    const ctx = c.getContext("2d");
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = brushSize;
    ctx.strokeStyle = "#111827";
    ctx.fillStyle = "white";
    ctx.fillRect(0,0,c.width,c.height);
    ctxRef.current = ctx;
  }, []);

  useEffect(() => {
    if (ctxRef.current) ctxRef.current.lineWidth = brushSize;
  }, [brushSize]);

  const getMyLocation = () => {
    if (!navigator.geolocation) return alert("이 브라우저에서는 위치를 지원하지 않아요.");
    navigator.geolocation.getCurrentPosition((pos) => {
      setLat(Number(pos.coords.latitude.toFixed(4)));
      setLon(Number(pos.coords.longitude.toFixed(4)));
    }, (err) => alert("위치 권한을 허용해 주세요."));
  };

  const isPast = (iso) => {
    const d = new Date(iso);
    const t = new Date();
    t.setHours(0,0,0,0);
    return d < t;
  }

  const fetchWeather = async () => {
    setLoading(true);
    setWeather(null);
    try {
      const base = isPast(date) ?
        "https://archive-api.open-meteo.com/v1/era5" :
        "https://api.open-meteo.com/v1/forecast";

      const params = new URLSearchParams({
        latitude: lat,
        longitude: lon,
        hourly: "temperature_2m,relative_humidity_2m,precipitation,weathercode",
        daily: "weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum",
        timezone: "auto",
        start_date: date,
        end_date: date
      });

      const res = await fetch(`${base}?${params.toString()}`);
      if (!res.ok) throw new Error("날씨 API 오류");
      const data = await res.json();

      // 요약 생성
      const daily = data.daily || {};
      const code = daily.weathercode?.[0];
      const max = daily.temperature_2m_max?.[0];
      const min = daily.temperature_2m_min?.[0];
      const rain = daily.precipitation_sum?.[0];

      const codeMap = {
        0: "맑음", 1: "대체로 맑음", 2: "구름 많음", 3: "흐림",
        45: "안개", 48: "서리 안개",
        51: "이슬비 약함", 53: "이슬비", 55: "이슬비 강함",
        61: "비 약함", 63: "비", 65: "비 강함",
        71: "눈 약함", 73: "눈", 75: "폭설",
        80: "소나기 약함", 81: "소나기", 82: "소나기 강함",
        95: "뇌우", 96: "우박 동반 뇌우", 99: "강한 우박 뇌우"
      };

      setWeather({
        summary: codeMap[code] || "날씨 정보",
        min, max, rain
      });
    } catch (e) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  };

  const getPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    const y = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
    return {x, y};
  };

  const down = (e) => {
    drawing.current = true;
    last.current = getPos(e);
  };
  const move = (e) => {
    if (!drawing.current) return;
    const p = getPos(e);
    const ctx = ctxRef.current;
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
  };
  const up = () => drawing.current = false;

  const clearCanvas = () => {
    const c = canvasRef.current;
    const ctx = ctxRef.current;
    ctx.fillStyle = "white";
    ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle = "#111827";
  };

  const saveEntry = () => {
    const c = canvasRef.current;
    const image = c.toDataURL("image/png");
    const entry = { id: Date.now(), date, lat, lon, weather, image };
    const next = [entry, ...entries];
    setEntries(next);
    localStorage.setItem("wd_entries", JSON.stringify(next));
    alert("저장 완료!");
  };

  const exportPNG = () => {
    const link = document.createElement("a");
    link.download = `diary-${date}.png`;
    link.href = canvasRef.current.toDataURL("image/png");
    link.click();
  };

  const loadEntry = (e) => {
    const img = new Image();
    img.onload = () => {
      const c = canvasRef.current;
      const ctx = ctxRef.current;
      ctx.drawImage(img, 0, 0, c.width, c.height);
    };
    img.src = e.image;
    setDate(e.date);
    setLat(e.lat);
    setLon(e.lon);
    setWeather(e.weather);
  };

  const deleteEntry = (id) => {
    const next = entries.filter(e => e.id !== id);
    setEntries(next);
    localStorage.setItem("wd_entries", JSON.stringify(next));
  };

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-6">
      <h1 className="text-2xl font-bold">그림일기 · 날씨</h1>

      <section className="grid md:grid-cols-3 gap-4">
        <div className="space-y-2">
          <label className="block text-sm font-medium">날짜</label>
          <input type="date" value={date} max={todayStr}
                 onChange={(e)=>setDate(e.target.value)}
                 className="w-full border rounded px-3 py-2" />
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-medium">위도 / 경도</label>
          <div className="flex gap-2">
            <input type="number" step="0.0001" value={lat}
                   onChange={(e)=>setLat(parseFloat(e.target.value))}
                   className="w-full border rounded px-3 py-2" placeholder="위도" />
            <input type="number" step="0.0001" value={lon}
                   onChange={(e)=>setLon(parseFloat(e.target.value))}
                   className="w-full border rounded px-3 py-2" placeholder="경도" />
          </div>
          <button onClick={getMyLocation}
                  className="text-sm underline mt-1">내 위치 자동으로 가져오기</button>
        </div>
        <div className="flex items-end">
          <button onClick={fetchWeather} disabled={loading}
                  className="w-full bg-black text-white rounded px-4 py-3">
            {loading ? "불러오는 중..." : "해당 날짜의 날씨 불러오기"}
          </button>
        </div>
      </section>

      <section className="flex flex-wrap gap-4 items-center">
        <div className="text-sm bg-white border rounded p-3 grow">
          <div className="font-semibold mb-1">날씨 요약</div>
          {weather ? (
            <div>
              <div>{weather.summary}</div>
              <div>최저 {Math.round(weather.min)}° / 최고 {Math.round(weather.max)}°</div>
              <div>강수량 {Math.round(weather.rain || 0)} mm</div>
            </div>
          ) : (
            <div className="text-gray-500">날짜와 위치를 선택하고 “날씨 불러오기”를 눌러주세요.</div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label className="text-sm">브러시</label>
          <input type="range" min="1" max="20" value={brushSize} onChange={(e)=>setBrushSize(parseInt(e.target.value))} />
          <button className="border rounded px-2 py-1" onClick={clearCanvas}>지우기</button>
          <button className="border rounded px-2 py-1" onClick={exportPNG}>PNG 내보내기</button>
          <button className="bg-black text-white rounded px-3 py-1" onClick={saveEntry}>일기 저장</button>
        </div>
      </section>

      <section className="bg-white border rounded p-2">
        <div className="w-full overflow-auto">
          <canvas
            ref={canvasRef}
            width={1024}
            height={600}
            className="border rounded w-full h-[360px] md:h-[420px] bg-white"
            onMouseDown={down} onMouseMove={move} onMouseUp={up} onMouseLeave={up}
            onTouchStart={down} onTouchMove={move} onTouchEnd={up}
          />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">내 일기</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {entries.map(e => (
            <div key={e.id} className="border rounded bg-white p-2 space-y-2">
              <div className="text-sm text-gray-500">{e.date}</div>
              <img src={e.image} alt="thumbnail" className="w-full h-40 object-cover border rounded" />
              <div className="text-sm">{e.weather?.summary} · {Math.round(e.weather?.min || 0)}°/{Math.round(e.weather?.max || 0)}°</div>
              <div className="flex gap-2">
                <button className="border rounded px-2 py-1" onClick={()=>loadEntry(e)}>불러오기</button>
                <button className="border rounded px-2 py-1" onClick={()=>deleteEntry(e.id)}>삭제</button>
              </div>
            </div>
          ))}
          {entries.length === 0 && <div className="text-gray-500">아직 저장한 일기가 없어요.</div>}
        </div>
      </section>

      <footer className="text-xs text-gray-500 pt-6 pb-10">
        데이터: Open-Meteo (Forecast/ERA5). 브라우저 로컬 저장소 사용.
      </footer>
    </div>
  );
}
