import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ExternalLink, LocateFixed, Search } from 'lucide-react';
import { BUTTON, BUTTON_STRONG, INPUT } from '../settings/parts';
import { DEPARTMENTS, distanceText, findHospitals, type Department, type HospitalResult, type Where } from './api';
import HospitalMap from './HospitalMap';

/**
 * 주변 병원 찾기. 진료과와 동네·주소(또는 현재 위치)로 카카오 지도 검색 결과를 지도와 목록으로 보여 줍니다.
 * 점수나 총평과 연결하지 않으며, 결과는 추천이 아닌 검색 결과입니다. 2026-12-01부터 AI 총평의 오른쪽 패널에 늘
 * 같은 자리로 있고, 제목은 패널 머리줄이 보여 줍니다.
 */
export default function NearbyHospitals() {
  const [department, setDepartment] = useState<Department>(DEPARTMENTS[0]);
  const [query, setQuery] = useState('');
  const [where, setWhere] = useState<Where | null>(null);
  const [result, setResult] = useState<HospitalResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const latest = useRef(0);
  useEffect(() => () => { latest.current++; }, []);

  // Only the latest search may show its result, so a slow earlier answer cannot replace a newer one.
  const search = async (next: Where, nextDepartment = department) => {
    const id = ++latest.current;
    setWhere(next);
    setBusy(true);
    setMessage('');
    setFailed(false);
    setResult(null);
    setSelected(null);
    try {
      const found = await findHospitals(nextDepartment, next);
      if (id === latest.current) setResult(found);
    } catch (error) {
      if (id === latest.current) {
        setFailed(true);
        setMessage(error instanceof Error ? error.message : '주변 병원을 찾지 못했어요.');
      }
    } finally {
      if (id === latest.current) setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (query.trim()) void search({ query });
    else setMessage('동네 이름이나 주소를 입력해 주세요.');
  };

  const locate = () => {
    if (!navigator.geolocation) {
      setMessage('이 기기에서는 현재 위치를 쓸 수 없어요. 동네 이름이나 주소로 찾아 주세요.');
      return;
    }
    const id = ++latest.current;
    setBusy(true);
    setMessage('');
    setFailed(false);
    setResult(null);
    setWhere(null);
    navigator.geolocation.getCurrentPosition(
      position => { if (id === latest.current) void search({ lat: position.coords.latitude, lng: position.coords.longitude }); },
      () => {
        if (id !== latest.current) return;
        setBusy(false);
        setMessage('현재 위치를 가져오지 못했어요. 동네 이름이나 주소로 찾아 주세요.');
      },
      { timeout: 10_000, maximumAge: 600_000 },
    );
  };

  const choose = (next: Department) => {
    setDepartment(next);
    if (where) void search(where, next);
  };

  return (
    <section aria-label="주변 병원 찾기" className="space-y-3">
      <div className="space-y-1">
        <p className="text-sm font-semibold text-heading">불편감이나 통증이 계속되면 전문의와 상담하세요.</p>
        <p className="text-xs text-muted">카카오 지도에서 찾은 병원을 거리순으로 보여 줘요. 추천이나 진료 판단이 아니에요.</p>
      </div>

      <div role="group" aria-label="진료과" className="flex flex-wrap gap-1.5">
        {DEPARTMENTS.map(item => (
          <button key={item} type="button" aria-pressed={department === item} disabled={busy} onClick={() => choose(item)}
            className={`ui-btn is-sm rounded-full ${department === item ? 'border-primary bg-primary-soft text-primary-soft-text' : ''}`}>
            {item}
          </button>
        ))}
      </div>

      {/* In the pane the place box takes the whole first row and the two buttons share the second; wider, one row. */}
      <form onSubmit={submit} className="grid grid-cols-2 gap-2 @lg:grid-cols-[1fr_auto_auto]">
        <input aria-label="동네 이름이나 주소" placeholder="예: 강남역, 분당구 정자동" maxLength={100} value={query}
          onChange={event => setQuery(event.target.value)} className={`${INPUT} col-span-2 @lg:col-span-1`} />
        <button type="submit" disabled={busy} className={BUTTON_STRONG}><Search aria-hidden="true" size={16} />찾기</button>
        <button type="button" disabled={busy} onClick={locate} className={BUTTON}><LocateFixed aria-hidden="true" size={16} />현재 위치</button>
      </form>
      <p className="text-xs text-muted">입력한 위치와 현재 위치는 이번 검색에만 쓰고 저장하지 않아요. 현재 위치는 약 1km 단위로만 보내요.</p>

      {busy && <p aria-live="polite" className="text-sm text-muted">주변 병원을 찾고 있어요…</p>}
      {message && <div role="alert" className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-danger-text">{message}</p>
        {failed && where && <button type="button" onClick={() => void search(where)} className={BUTTON}>다시 시도</button>}
      </div>}

      {result && (
        <div className="space-y-3">
          <p className="text-xs text-muted">{`${result.center.label} 기준 · 반경 5km`}</p>
          <HospitalMap result={result} selected={selected} onSelect={setSelected} />
          {result.hospitals.length ? (
            <ul className="divide-y divide-border">
              {result.hospitals.map(hospital => (
                <li key={hospital.id} className={`flex flex-wrap items-start justify-between gap-2 rounded-md px-1.5 py-2.5 ${selected === hospital.id ? 'bg-nav-active' : ''}`}>
                  <button type="button" onClick={() => setSelected(hospital.id)} className="min-w-0 flex-1 text-left">
                    <span className="block font-semibold text-heading">{hospital.name}</span>
                    <span className="block text-xs text-muted">{`${hospital.category} · ${distanceText(hospital.distance)}`}</span>
                    <span className="block text-xs text-muted">
                      {hospital.address}
                      {hospital.address && hospital.phone && ' · '}
                      {hospital.phone && <span className="whitespace-nowrap">{hospital.phone}</span>}
                    </span>
                  </button>
                  {hospital.url && (
                    <a href={hospital.url} target="_blank" rel="noreferrer" className="ui-btn is-sm">
                      <ExternalLink aria-hidden="true" size={14} />카카오맵에서 보기
                    </a>
                  )}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">{`반경 5km 안에서 ${department}를 찾지 못했어요.`}</p>}
        </div>
      )}
    </section>
  );
}
