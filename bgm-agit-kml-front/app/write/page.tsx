'use client';

import { motion } from 'framer-motion';
import styled from 'styled-components';

import React, { useEffect, useRef, useState } from 'react';

import {
  useFetchDetailWrite,
  useFetchRecentMembers,
  useFetchRecordUser,
  useFetchYakuman,
} from '@/services/record.service';
import { useRecordUserStore, useUserStore } from '@/store/user';
import { Check, Plus, TrashSimple } from 'phosphor-react';
import { useDetailRecordStore, useYakumanStore } from '@/store/record';
import { useInsertPost, useUpdatePost } from '@/services/main.service';
import { alertDialog, confirmDialog } from '@/utils/alert';
import Swal from 'sweetalert2';
import { useRouter, useSearchParams } from 'next/navigation';
import { useFetchSettingRefund } from '@/services/setting.service';
import { useSettingRefundStore } from '@/store/setting';
import {
  uploadYakumanFile,
  fetchFileViewUrls,
} from '@/services/yakumanFile.service';
import { uploadSanbaemanFile } from '@/services/sanbaemanFile.service';
import api from '@/lib/axiosInstance';
import { formatYakumanName, joinYakumanNames, splitYakumanName } from '@/utils/yakuman';

const DIRECTIONS = [
  { key: 'EAST', label: '동', color: '#415B9C' },
  { key: 'SOUTH', label: '남', color: '#8E6FB5' },
  { key: 'WEST', label: '서', color: '#E38B29' },
  { key: 'NORTH', label: '북', color: '#6DAE81' },
] as const;

const LEADER_POSITIONS = [
  { label: '동장', value: 'EAST' },
  { label: '남장', value: 'SOUTH' },
  { label: '서장', value: 'WEST' },
  { label: '북장', value: 'NORTH' },
];

const TOURNAMENT_OPTIONS = [
  { label: '예', value: 'Y' },
  { label: '아니오', value: 'N' },
];

type DirectionKey = (typeof DIRECTIONS)[number]['key'];

type YakumanRow = {
  // 수정 화면에서 불러온 기존 역만 행의 DB id. 새로 추가한 행은 null.
  // 저장 때 이 값을 보내야 서버가 기존 행을 고친다 — 안 보내면 행을 새로 만들고 옛 행을 지워 사진이 떨어진다
  dbId: number | null;
  search: string;
  userId: number | null;
  // 한 화료에 겹친 역만들(대삼원 + 자일색 등). 첫 칸은 늘 있고, 빈 칸(null)은 저장 때 무시한다
  yakumanIds: (number | null)[];
  // 현재 행에 연결된 BgmAgitFile id (업로드 직후 또는 기존 데이터 로드 시 채워짐)
  fileId: number | null;
  // detail 로드 시 받은 원본 fileId (변경 감지용)
  originalFileId: number | null;
  uploadStatus: 'idle' | 'uploading' | 'failed';
};

// 삼배만은 종류 마스터 없이 역(yaku) 멀티선택으로 입력받는다.
// selectedYaku: { 역 key → 개수 }, furo: 후로(鳴き) 여부(멘젠이면 false).
type SanbaemanRow = {
  // 기존 삼배만 행의 DB id (YakumanRow.dbId 와 같은 이유)
  dbId: number | null;
  search: string;
  userId: number | null;
  furo: boolean;
  selectedYaku: Record<string, number>;
  fileId: number | null;
  originalFileId: number | null;
  uploadStatus: 'idle' | 'uploading' | 'failed';
};

// han: 멘젠 한수, openHan: 후로 시 한수(쿠이사가리 반영). menzenOnly는 openHan 불필요.
// hasCount: 개수 입력(도라 계열, 개당 1한).
type YakuOption = {
  key: string;
  label: string;
  han: number;
  openHan?: number;
  hasCount?: boolean;
  menzenOnly?: boolean;
};

// 삼배만 구성 역 후보 (프론트 고정 목록).
// menzenOnly: 후로 시 성립 불가 → 후로 선택하면 자동 비활성/해제.
const YAKU_OPTIONS: YakuOption[] = [
  { key: 'riichi', label: '리치', han: 1, menzenOnly: true },
  { key: 'ippatsu', label: '일발', han: 1, menzenOnly: true },
  { key: 'menzentsumo', label: '멘젠쯔모', han: 1, menzenOnly: true },
  { key: 'pinfu', label: '핑후', han: 1, menzenOnly: true },
  { key: 'tanyao', label: '탕야오', han: 1, openHan: 1 },
  { key: 'iipeikou', label: '이페코', han: 1, menzenOnly: true },
  // 역패: 자풍/장풍(동남서북) + 삼원패(백발중), 각 1한
  { key: 'yakuhai_east', label: '동', han: 1, openHan: 1 },
  { key: 'yakuhai_south', label: '남', han: 1, openHan: 1 },
  { key: 'yakuhai_west', label: '서', han: 1, openHan: 1 },
  { key: 'yakuhai_north', label: '북', han: 1, openHan: 1 },
  { key: 'yakuhai_haku', label: '백', han: 1, openHan: 1 },
  { key: 'yakuhai_hatsu', label: '발', han: 1, openHan: 1 },
  { key: 'yakuhai_chun', label: '중', han: 1, openHan: 1 },
  // 더블 풍패(장풍=자풍): 후로와 무관하게 2한
  { key: 'double_east', label: '더블동', han: 2, openHan: 2 },
  { key: 'double_south', label: '더블남', han: 2, openHan: 2 },
  { key: 'double_west', label: '더블서', han: 2, openHan: 2 },
  { key: 'double_north', label: '더블북', han: 2, openHan: 2 },
  { key: 'sanshoku', label: '삼색동순', han: 2, openHan: 1 },
  { key: 'sanshokudoukou', label: '삼색동각', han: 2, openHan: 2 },
  { key: 'ittsuu', label: '일기통관', han: 2, openHan: 1 },
  { key: 'chanta', label: '찬타', han: 2, openHan: 1 },
  { key: 'junchan', label: '준찬타', han: 3, openHan: 2 },
  { key: 'toitoi', label: '또이또이', han: 2, openHan: 2 },
  { key: 'sanankou', label: '삼안커', han: 2, openHan: 2 },
  { key: 'sankantsu', label: '삼짱즈', han: 2, openHan: 2 },
  { key: 'shousangen', label: '소삼원', han: 2, openHan: 2 },
  { key: 'honroutou', label: '혼노두', han: 2, openHan: 2 },
  { key: 'chiitoitsu', label: '치또이쯔', han: 2, menzenOnly: true },
  { key: 'honitsu', label: '혼일색', han: 3, openHan: 2 },
  { key: 'chinitsu', label: '청일색', han: 6, openHan: 5 },
  { key: 'ryanpeikou', label: '량페코', han: 3, menzenOnly: true },
  { key: 'dora', label: '도라', han: 1, hasCount: true },
  { key: 'akadora', label: '아카도라', han: 1, hasCount: true },
  { key: 'uradora', label: '우라도라', han: 1, hasCount: true },
];

const FURO_TOKEN = '후로';

// 선택된 역 + 멘젠/후로로 총 판수 계산. (부·깡 등 세부는 무시한 근사치)
const computeHan = (furo: boolean, selected: Record<string, number>): number => {
  let total = 0;
  YAKU_OPTIONS.forEach((y) => {
    const c = selected[y.key];
    if (c == null) return;
    if (y.hasCount) {
      total += c * y.han;
    } else {
      total += furo ? (y.openHan ?? 0) : y.han;
    }
  });
  return total;
};

// 판수 → 등급 라벨 (11~12판 삼배만, 13판+ 역만급)
const hanGradeLabel = (han: number): string => {
  if (han >= 13) return '역만급';
  if (han >= 11) return '삼배만';
  return '삼배만 미만';
};

const YAKUHAI_KEYS = [
  'yakuhai_east',
  'yakuhai_south',
  'yakuhai_west',
  'yakuhai_north',
  'yakuhai_haku',
  'yakuhai_hatsu',
  'yakuhai_chun',
];

// 더블 풍패 — 역패(자패)와 같은 성질이라 단일 역패와 동일한 충돌 규칙을 적용한다.
const DOUBLE_WIND_KEYS = ['double_east', 'double_south', 'double_west', 'double_north'];

// 함께 성립할 수 없는 역 조합(양립 불가). 대칭으로 채운다. (1차 규칙 — 클럽 기준으로 가감)
const CONFLICTS: Record<string, Set<string>> = (() => {
  const m: Record<string, Set<string>> = {};
  const pair = (a: string, b: string) => {
    if (a === b) return;
    if (!m[a]) m[a] = new Set();
    if (!m[b]) m[b] = new Set();
    m[a].add(b);
    m[b].add(a);
  };
  const link = (as: string[], bs: string[]) => as.forEach((a) => bs.forEach((b) => pair(a, b)));

  link(['chinitsu'], ['honitsu']); // 청일색 ↔ 혼일색
  link(['chinitsu', 'honitsu'], ['sanshoku', 'sanshokudoukou']); // 일색 ↔ 삼색
  link(['iipeikou'], ['ryanpeikou']); // 이페코 ↔ 량페코
  link(['chanta'], ['junchan']); // 찬타 ↔ 준찬타
  // 핑후(시퀀스/노트리플) ↔ 트리플·소삼원·혼노두·치또이·역패
  link(['pinfu'], ['toitoi', 'sanankou', 'sankantsu', 'chiitoitsu', 'shousangen', 'honroutou', ...YAKUHAI_KEYS, ...DOUBLE_WIND_KEYS]);
  // 또이또이(올트리플) ↔ 시퀀스 필요 역·치또이·찬타/준찬타(→혼노두/청노두)
  link(['toitoi'], ['iipeikou', 'ryanpeikou', 'sanshoku', 'ittsu', 'chiitoitsu', 'chanta', 'junchan']);
  // 치또이쯔(7페어, 멜드 없음) ↔ 멜드/트리플 계열
  link(
    ['chiitoitsu'],
    ['sanankou', 'sankantsu', 'iipeikou', 'ryanpeikou', 'sanshoku', 'sanshokudoukou', 'ittsu', 'chanta', 'junchan', 'shousangen', ...YAKUHAI_KEYS, ...DOUBLE_WIND_KEYS]
  );
  // 탕야오(노 야오추/자패) ↔ 찬타/준찬타/혼노두/소삼원/혼일색/역패
  link(['tanyao'], ['chanta', 'junchan', 'honroutou', 'shousangen', 'honitsu', ...YAKUHAI_KEYS, ...DOUBLE_WIND_KEYS]);
  // 청일색(자패 없음) ↔ 자패 포함 역
  link(['chinitsu'], ['chanta', 'honroutou', 'shousangen', ...YAKUHAI_KEYS, ...DOUBLE_WIND_KEYS]);
  // 준찬타(자패 없음) ↔ 자패 포함 역
  link(['junchan'], ['honitsu', 'honroutou', 'shousangen', ...YAKUHAI_KEYS, ...DOUBLE_WIND_KEYS]);
  // 혼노두(올 야오추) ↔ 시퀀스/삼색동각
  link(['honroutou'], ['iipeikou', 'ryanpeikou', 'sanshoku', 'sanshokudoukou', 'ittsu', 'pinfu']);
  // 더블 풍패는 한 손에 하나뿐(장풍=자풍) → 더블끼리, 그리고 단일 풍패(동남서북) 모두 동시 선택 불가
  const WIND_YAKUHAI_KEYS = ['yakuhai_east', 'yakuhai_south', 'yakuhai_west', 'yakuhai_north'];
  link(DOUBLE_WIND_KEYS, DOUBLE_WIND_KEYS);
  link(DOUBLE_WIND_KEYS, WIND_YAKUHAI_KEYS);

  return m;
})();

// 현재 선택에서 서로 충돌하는 역 key 집합
const getConflicts = (selected: Record<string, number>): Set<string> => {
  const keys = Object.keys(selected);
  const out = new Set<string>();
  keys.forEach((a) => {
    keys.forEach((b) => {
      if (a !== b && CONFLICTS[a]?.has(b)) {
        out.add(a);
        out.add(b);
      }
    });
  });
  return out;
};

// 선택된 역 → 저장/표시용 문자열 (예: "후로·청일색·도라3"). 멘젠이면 후로 토큰 없음.
const buildSanbaemanName = (furo: boolean, selected: Record<string, number>): string => {
  const parts = YAKU_OPTIONS.filter((y) => selected[y.key] != null).map((y) =>
    y.hasCount ? `${y.label}${selected[y.key]}` : y.label
  );
  return [...(furo ? [FURO_TOKEN] : []), ...parts].join('·');
};

// 저장 문자열 → { furo, selectedYaku } 복원. 매칭 안 되는 토큰(과거 자유 텍스트)은 무시.
const parseSanbaemanName = (
  name: string
): { furo: boolean; selectedYaku: Record<string, number> } => {
  const selectedYaku: Record<string, number> = {};
  let furo = false;
  if (!name) return { furo, selectedYaku };
  name.split('·').forEach((raw) => {
    const token = raw.trim();
    if (!token) return;
    if (token === FURO_TOKEN) {
      furo = true;
      return;
    }
    const countOpt = YAKU_OPTIONS.find(
      (y) => y.hasCount && token.startsWith(y.label) && /^\d+$/.test(token.slice(y.label.length))
    );
    if (countOpt) {
      selectedYaku[countOpt.key] = Number(token.slice(countOpt.label.length));
      return;
    }
    const exact = YAKU_OPTIONS.find((y) => y.label === token);
    if (exact) selectedYaku[exact.key] = 1;
  });
  return { furo, selectedYaku };
};

export default function Write() {
  const { insert } = useInsertPost();
  const { update } = useUpdatePost();

  const user = useUserStore((state) => state.user);
  const router = useRouter();

  const [detailId, setDetailId] = useState<string | null>(null);
  const [tournamentStatus, setTournamentStatus] = useState<string | null>(null);
  const [title, setTitle] = useState({ title: '', content: '' });

  const fetchDetailWrite = useFetchDetailWrite();
  const detailData = useDetailRecordStore((state) => state.detailRecord);

  const [changeReason, setChangeReason] = useState('');

  const inputRef = React.useRef<HTMLInputElement>(null);

  //이미지
  const [heroImages, setHeroImages] = useState<string[]>([]);
  const [sbHeroImages, setSbHeroImages] = useState<string[]>([]);

  const handleImageChange = async (idx: number, file: File) => {
    const url = URL.createObjectURL(file);
    setHeroImages((prev) => {
      const next = [...prev];
      next[idx] = url;
      return next;
    });

    // 즉시 S3 업로드 시작
    setYakumanRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, uploadStatus: 'uploading' } : r))
    );

    try {
      const res = await uploadYakumanFile(file);
      setYakumanRows((prev) =>
        prev.map((r, i) =>
          i === idx ? { ...r, fileId: res.fileId, uploadStatus: 'idle' } : r
        )
      );
    } catch (e) {
      console.error('[yakuman-file] upload 실패', e);
      setYakumanRows((prev) =>
        prev.map((r, i) => (i === idx ? { ...r, uploadStatus: 'failed' } : r))
      );
      await alertDialog('이미지 업로드에 실패했습니다. 다시 시도해주세요.', 'error');
    }
  };

  const handleSanbaemanImageChange = async (idx: number, file: File) => {
    const url = URL.createObjectURL(file);
    setSbHeroImages((prev) => {
      const next = [...prev];
      next[idx] = url;
      return next;
    });

    setSanbaemanRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, uploadStatus: 'uploading' } : r))
    );

    try {
      const res = await uploadSanbaemanFile(file);
      setSanbaemanRows((prev) =>
        prev.map((r, i) =>
          i === idx ? { ...r, fileId: res.fileId, uploadStatus: 'idle' } : r
        )
      );
    } catch (e) {
      console.error('[sanbaeman-file] upload 실패', e);
      setSanbaemanRows((prev) =>
        prev.map((r, i) => (i === idx ? { ...r, uploadStatus: 'failed' } : r))
      );
      await alertDialog('이미지 업로드에 실패했습니다. 다시 시도해주세요.', 'error');
    }
  };

  const fetchRecordUser = useFetchRecordUser();
  const fetchRecentMembers = useFetchRecentMembers();
  const fetchYakuman = useFetchYakuman();
  const recordUser = useRecordUserStore((state) => state.recordUser);

  /** 최근 기록에 등장한 회원(최근순 distinct) — 칩으로 빠르게 자리 채우기용 */
  const [recentNicks, setRecentNicks] = useState<
    { id: number; nickName: string }[]
  >([]);

  /** 역만/삼배만 행 추가 시 새로 생긴 행으로 스크롤하기 위한 ref + 플래그
   *  (플래그는 "추가 버튼" 클릭 때만 켜서, 수정 모드 데이터 로드 시엔 스크롤 안 되게 함) */
  const lastYakumanRef = useRef<HTMLElement | null>(null);
  const lastSanbaemanRef = useRef<HTMLElement | null>(null);
  const pendingYakumanScroll = useRef(false);
  const pendingSanbaemanScroll = useRef(false);

  /** 모바일 키보드 "다음" - 같은 종류 칸끼리 동→남→서→북 포커스 이동용 ref 맵 */
  const searchRefs = useRef<Record<DirectionKey, HTMLInputElement | null>>({
    EAST: null, SOUTH: null, WEST: null, NORTH: null,
  });
  const scoreRefs = useRef<Record<DirectionKey, HTMLInputElement | null>>({
    EAST: null, SOUTH: null, WEST: null, NORTH: null,
  });

  const yakumanData = useYakumanStore((state) => state.yakuman);

  //점수
  const fetchSettingRefund = useFetchSettingRefund();
  const refundData = useSettingRefundStore((state) => state.refund);

  /** 대회 진행 중일 때 active 대회의 반환점 (없으면 일반 반환점으로 fallback) */
  const [tournamentTurning, setTournamentTurning] = useState<number | null>(null);

  /** 장 선택 */
  const [leader, setLeader] = useState('SOUTH');

  /** 토너먼트 여부 선택 */
  const [tournament, setTournament] = useState('');

  /** 각 방향 기록 */
  const [records, setRecords] = useState<
    Record<
      DirectionKey,
      {
        recordId?: number | null;
        userId: number | null;
        score: string;
        search: string;
      }
    >
  >({
    EAST: { recordId: null, userId: null, score: '', search: '' },
    SOUTH: { recordId: null, userId: null, score: '', search: '' },
    WEST: { recordId: null, userId: null, score: '', search: '' },
    NORTH: { recordId: null, userId: null, score: '', search: '' },
  });

  const [yakumanRows, setYakumanRows] = useState<YakumanRow[]>([]);
  const [memo, setMemo] = useState('');

  const [sanbaemanRows, setSanbaemanRows] = useState<SanbaemanRow[]>([]);
  const [sbMemo, setSbMemo] = useState('');

  /** 각 자리 점수의 사용자 수정 시각. 0 = 사용자가 직접 안 만짐(자동계산 후보) */
  const [scoreEditTime, setScoreEditTime] = useState<Record<DirectionKey, number>>({
    EAST: 0,
    SOUTH: 0,
    WEST: 0,
    NORTH: 0,
  });

  /** 점수 비면 0으로(자동계산 후보), 값 있으면 현재 시각으로 마킹 */
  const markScoreEdited = (key: DirectionKey, newScore: string) => {
    setScoreEditTime((prev) => ({
      ...prev,
      [key]: newScore === '' ? 0 : Date.now(),
    }));
  };

  const rankedRecords = Object.entries(records)
    .map(([seat, data]) => ({
      seat,
      ...data,
      score: Number(data.score), // 숫자로 변환
    }))
    .sort((a, b) => b.score - a.score)
    .map((r, idx) => ({
      recordId: r.recordId,
      memberId: r.userId,
      recordScore: r.score, // 이미 숫자
      recordRank: idx + 1,
      recordSeat: r.seat, // EAST | SOUTH | WEST | NORTH
    }));

  /** 행에서 고른 역만들을 저장 형식("대삼원,자일색")으로 */
  const yakumanNameOf = (row: YakumanRow) =>
    joinYakumanNames(
      row.yakumanIds.map((id) => yakumanData.find((y) => y.id === id)?.yakumanName)
    );

  const setYakumanIdAt = (rowIdx: number, slot: number, id: number | null) =>
    setYakumanRows((prev) =>
      prev.map((r, i) =>
        i === rowIdx ? { ...r, yakumanIds: r.yakumanIds.map((v, j) => (j === slot ? id : v)) } : r
      )
    );

  useEffect(() => {
    fetchRecordUser();
    fetchRecentMembers(setRecentNicks);
    fetchYakuman();
    fetchSettingRefund();
  }, []);

  /** 닉네임 검색 필터 */
  const filteredUsers = (search: string) => {
    if (!search) return recordUser;
    return recordUser.filter((u) => u.nickName.toLowerCase().includes(search.toLowerCase()));
  };

  // 최근 닉네임 칩은 드롭다운 목록(recordUser = 마작 이용 회원)에 있는 사람만 노출.
  // 드롭다운에 없는 회원은 골라도 select에 표시되지 않아 "보이지 않게 배정"되는 문제 방지.
  const selectableRecentNicks = recentNicks.filter((m) =>
    recordUser.some((u) => u.id === m.id)
  );

  /** 최근 닉네임 칩 클릭 → 비어있는 다음 자리(동→남→서→북)에 채움 */
  const handleRecentPick = (memberId: number) => {
    // 이미 다른 자리에 배정된 회원이면 무시 (같은 사람 중복 자리 방지)
    if (Object.values(records).some((r) => r.userId === memberId)) return;
    // 동→남→서→북 순서로 첫 빈 자리 탐색
    const target = DIRECTIONS.find(({ key }) => records[key].userId == null);
    if (!target) return; // 4자리 모두 참
    setRecords((prev) => ({
      ...prev,
      [target.key]: { ...prev[target.key], userId: memberId, search: '' },
    }));
  };

  /** 닉네임 잘못 입력 대비 — 4자리 닉네임 일괄 초기화 (점수는 유지) */
  const handleResetNicknames = async () => {
    const has = Object.values(records).some((r) => r.userId != null);
    if (!has) return;
    const ok = await confirmDialog('닉네임을 모두 초기화할까요?', 'warning');
    if (!ok.isConfirmed) return;
    setRecords((prev) => {
      const next = { ...prev };
      (Object.keys(next) as DirectionKey[]).forEach((k) => {
        next[k] = { ...next[k], userId: null, search: '' };
      });
      return next;
    });
  };

  /** 모바일 키보드 "다음" - 같은 종류 칸끼리 동→남→서→북 이동 (마지막은 키보드 닫기) */
  const focusNextField = (
    refs: React.RefObject<Record<DirectionKey, HTMLInputElement | null>>,
    key: DirectionKey,
    el: HTMLInputElement,
  ) => {
    const order = DIRECTIONS.map((d) => d.key);
    const nextKey = order[order.indexOf(key) + 1];
    if (nextKey) refs.current[nextKey]?.focus();
    else el.blur(); // 북(마지막)이면 가상 키보드 닫기
  };

  /** 본인 닉네임 자동 입력 - 역만 행 */
  const handleSelfFillYakuman = async (idx: number) => {
    if (!user) {
      await alertDialog('로그인이 필요합니다.', 'error');
      return;
    }
    const meId = Number(user.id);
    if (!recordUser.some((u) => u.id === meId)) {
      await alertDialog('회원 목록에서 본인 정보를 찾을 수 없습니다.', 'error');
      return;
    }
    setYakumanRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, userId: meId, search: '' } : r))
    );
  };

  /** 본인 닉네임 자동 입력 - 삼배만 행 */
  const handleSelfFillSanbaeman = async (idx: number) => {
    if (!user) {
      await alertDialog('로그인이 필요합니다.', 'error');
      return;
    }
    const meId = Number(user.id);
    if (!recordUser.some((u) => u.id === meId)) {
      await alertDialog('회원 목록에서 본인 정보를 찾을 수 없습니다.', 'error');
      return;
    }
    setSanbaemanRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, userId: meId, search: '' } : r))
    );
  };

  const handleSubmit = async () => {
    if (!user) {
      await alertDialog('유저 정보가 없습니다. \n 로그인 후 이용해주세요.', 'error');
      router.push('/login');
      return;
    }

    const message = detailId ? '수정 하시겠습니까?' : '등록 하시겠습니까?';
    const method = detailId ? update : insert;

    const result = await confirmDialog(message, 'warning');
    if (!result.isConfirmed) return;

    if (!validateForm()) return;

    // 업로드 진행 중인 행이 있으면 막기
    if (
      yakumanRows.some((r) => r.uploadStatus === 'uploading') ||
      sanbaemanRows.some((r) => r.uploadStatus === 'uploading')
    ) {
      await alertDialog('이미지 업로드가 끝나길 기다려주세요.', 'warning');
      return;
    }
    if (
      yakumanRows.some((r) => r.uploadStatus === 'failed') ||
      sanbaemanRows.some((r) => r.uploadStatus === 'failed')
    ) {
      await alertDialog('업로드 실패한 이미지가 있습니다. 다시 선택해주세요.', 'error');
      return;
    }

    // 삼배만 역 조합 모순 시 한 번 더 확인 (경고는 비차단, 저장 전 확인만)
    const hasSanbaemanConflict = sanbaemanRows.some(
      (row) => Object.keys(row.selectedYaku).length > 0 && getConflicts(row.selectedYaku).size > 0
    );
    if (hasSanbaemanConflict) {
      const conflictConfirm = await confirmDialog(
        '함께 성립하기 어려운 역 조합이 있습니다. 그래도 저장할까요?',
        'warning'
      );
      if (!conflictConfirm.isConfirmed) return;
    }

    const yakumansBody = yakumanRows
      .filter((row) => row.userId && yakumanNameOf(row))
      .map((row) => {
        const yakumanName = yakumanNameOf(row);
        const files: { id: number; fileProcessStatus: 'CREATE' | 'DELETE' | 'NORMAL' }[] = [];
        // 기존 파일이 있었는데 새 파일로 교체된 경우 → 기존 DELETE
        if (row.originalFileId && row.fileId !== row.originalFileId) {
          files.push({ id: row.originalFileId, fileProcessStatus: 'DELETE' });
        }
        // 새로 추가된 파일 → CREATE
        if (row.fileId && row.fileId !== row.originalFileId) {
          files.push({ id: row.fileId, fileProcessStatus: 'CREATE' });
        }
        // 변경 없음 → NORMAL (서버 측 no-op)
        if (row.fileId && row.fileId === row.originalFileId) {
          files.push({ id: row.fileId, fileProcessStatus: 'NORMAL' });
        }
        // 기존 파일이 있었는데 사용자가 지운 경우 → DELETE
        if (!row.fileId && row.originalFileId) {
          files.push({ id: row.originalFileId, fileProcessStatus: 'DELETE' });
        }

        return {
          ...(detailId && row.dbId ? { yakumanId: row.dbId } : {}),
          memberId: row.userId,
          yakumanName,
          yakumanCont: memo || `${formatYakumanName(yakumanName)} 역만`,
          files: { fileType: 'YAKUMAN', files },
        };
      });

    const sanbaemansBody = sanbaemanRows
      .filter((row) => row.userId && Object.keys(row.selectedYaku).length > 0)
      .map((row) => {
        const files: { id: number; fileProcessStatus: 'CREATE' | 'DELETE' | 'NORMAL' }[] = [];
        if (row.originalFileId && row.fileId !== row.originalFileId) {
          files.push({ id: row.originalFileId, fileProcessStatus: 'DELETE' });
        }
        if (row.fileId && row.fileId !== row.originalFileId) {
          files.push({ id: row.fileId, fileProcessStatus: 'CREATE' });
        }
        if (row.fileId && row.fileId === row.originalFileId) {
          files.push({ id: row.fileId, fileProcessStatus: 'NORMAL' });
        }
        if (!row.fileId && row.originalFileId) {
          files.push({ id: row.originalFileId, fileProcessStatus: 'DELETE' });
        }

        const sanbaemanName = buildSanbaemanName(row.furo, row.selectedYaku);

        return {
          ...(detailId && row.dbId ? { sanbaemanId: row.dbId } : {}),
          memberId: row.userId,
          sanbaemanName,
          sanbaemanCont: sbMemo || `${sanbaemanName} 삼배만`,
          files: { fileType: 'SANBAEMAN', files },
        };
      });

    const passwordResult = await Swal.fire({
      title: '점수 입력 비밀번호',
      input: 'password',
      inputLabel: '관리자가 설정한 비밀번호를 입력해주세요.',
      inputAttributes: {
        autocomplete: 'current-password',
      },
      showCancelButton: true,
      confirmButtonText: detailId ? '수정' : '등록',
      cancelButtonText: '취소',
      reverseButtons: true,
      confirmButtonColor: '#4A90E2',
      cancelButtonColor: '#757575',
    });

    if (!passwordResult.isConfirmed) return;
    const password = passwordResult.value ?? '';

    const body: Record<string, unknown> = {
      wind: leader,
      tournamentStatus,
      password,
      records: rankedRecords
        .filter((r) => r.memberId)
        .map((r) => {
          const record = records[r.recordSeat as DirectionKey];
          return {
            ...(detailId && record.recordId ? { recordId: record.recordId } : {}),
            memberId: r.memberId,
            recordScore: r.recordScore,
            recordRank: r.recordRank,
            recordSeat: r.recordSeat,
          };
        }),
      yakumans: yakumansBody,
      sanbaemans: sanbaemansBody,
    };

    if (detailId) {
      body.matchsId = Number(detailId);
      body.changeReason = changeReason;
    }

    method({
      url: '/bgm-agit/record',
      body,
      ignoreErrorRedirect: true,
      onSuccess: async () => {
        await alertDialog('기록이 저장되었습니다.', 'success');
        router.push('/day-record');
      },
    });
  };

  const validateForm = () => {
    if (
      detailId &&
      !user?.roles.includes('ROLE_ADMIN') &&
      !user?.roles.includes('ROLE_MENTOR')
    ) {
      alertDialog('수정은 관리자 또는 멘토만 가능합니다.', 'error');
      router.push('/');
      return false;
    }
    // 국길이 선택
    if (!leader) {
      alertDialog('국 길이를 선택해주세요.', 'error');
      return false;
    }

    // records: 4명 전부 선택됐는지
    const selectedUsers = Object.values(records).filter((r) => r.userId);
    if (selectedUsers.length !== 4) {
      alertDialog('동·서·남·북 모든 플레이어를 선택해주세요.', 'error');
      return false;
    }

    // yakuman 검증
    if (yakumanRows.length > 0) {
      for (let i = 0; i < yakumanRows.length; i++) {
        const row = yakumanRows[i];

        if (!row.userId) {
          alertDialog(`역만 ${i + 1}번: 닉네임을 선택해주세요.`, 'error');
          return false;
        }

        if (!row.yakumanIds[0]) {
          alertDialog(`역만 ${i + 1}번: 역만을 선택해주세요.`, 'error');
          return false;
        }

        if (!memo.trim()) {
          alertDialog('역만이 있을 경우 비고(내용)는 필수입니다.', 'error');
          return false;
        }
      }
    }

    // sanbaeman 검증
    if (sanbaemanRows.length > 0) {
      for (let i = 0; i < sanbaemanRows.length; i++) {
        const row = sanbaemanRows[i];

        if (!row.userId) {
          alertDialog(`삼배만 ${i + 1}번: 닉네임을 선택해주세요.`, 'error');
          return false;
        }

        if (Object.keys(row.selectedYaku).length === 0) {
          alertDialog(`삼배만 ${i + 1}번: 역을 1개 이상 선택해주세요.`, 'error');
          return false;
        }

        const han = computeHan(row.furo, row.selectedYaku);
        if (han < 11 || han > 12) {
          alertDialog(
            `삼배만 ${i + 1}번: 삼배만은 11~12판만 저장할 수 있습니다. (현재 ${han}판)`,
            'error'
          );
          return false;
        }

        if (!sbMemo.trim()) {
          alertDialog('삼배만이 있을 경우 비고(내용)는 필수입니다.', 'error');
          return false;
        }
      }
    }

    return true;
  };

  const setTournamentTitle = () => {
    setTitle({
      title: 'Tournament Entry',
      content: '대회 경기 결과를 입력하고 공식 기록으로 관리하세요.',
    });
  };

  const setRecordTitle = () => {
    setTitle({
      title: 'Record Entry',
      content: '플레이 결과를 입력하고 나만의 기록을 쌓아보세요.',
    });
  };

  //detail 로직 + 진입 시 오늘 대회 자동 감지
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    setDetailId(id);

    // 수정 모드: detailData가 도착하면 그쪽에서 tournamentStatus를 세팅하니 여기선 패스
    if (id) return;

    // 신규 입력: active 대회의 [start, end] 시간 범위 안이면 자동으로 대회 모드 전환
    api
      .get('/bgm-agit/tournaments/active')
      .then((res) => {
        const active = res.data;
        const inSchedule =
          !!active &&
          active.startDate &&
          active.endDate &&
          active.startTime &&
          active.endTime &&
          (() => {
            const start = new Date(`${active.startDate}T${active.startTime}`);
            const end = new Date(`${active.endDate}T${active.endTime}`);
            const now = new Date();
            return now >= start && now <= end;
          })();

        if (inSchedule) {
          setTournamentStatus('Y');
          const turning = active.tournamentSettingTurning;
          setTournamentTurning(typeof turning === 'number' ? turning : null);
          setTournamentTitle();
        } else {
          setTournamentStatus('N');
          setTournamentTurning(null);
          setRecordTitle();
        }
      })
      .catch(() => {
        setTournamentStatus('N');
        setTournamentTurning(null);
        setRecordTitle();
      });
  }, []);

  useEffect(() => {
    //권한 없을경우 메인으로
    if (detailId) {
      fetchDetailWrite(detailId);
    }
  }, [detailId]);

  useEffect(() => {
    if (!detailId || !detailData) return;

    // 국 길이
    setLeader(detailData.wind);
    setTournamentStatus(detailData.tournamentStatus);

    // 대회 기록이면 detail 응답의 tournamentTurning을 사용 (종료된 대회도 정확하게 자동계산됨)
    if (detailData.tournamentStatus === 'Y') {
      setTournamentTurning(
        typeof detailData.tournamentTurning === 'number' ? detailData.tournamentTurning : null
      );
      setTournamentTitle();
    } else {
      setTournamentTurning(null);
      setRecordTitle();
    }

    // records
    const nextRecords = {
      EAST: { recordId: null, userId: null, score: '', search: '' },
      SOUTH: { recordId: null, userId: null, score: '', search: '' },
      WEST: { recordId: null, userId: null, score: '', search: '' },
      NORTH: { recordId: null, userId: null, score: '', search: '' },
    };

    detailData.records.forEach((r) => {
      nextRecords[r.recordSeat] = {
        recordId: r.recordId,
        userId: r.memberId,
        score: String(r.recordScore),
        search: '',
      };
    });

    setRecords(nextRecords);

    // detail 로드된 점수는 이미 확정값이므로 자동계산이 덮어쓰지 않도록 4자리 모두 edited 마킹.
    // 사용자가 점수를 비우거나 직접 수정하면 markScoreEdited가 다시 0으로 리셋해 후보 복귀.
    const now = Date.now();
    setScoreEditTime({
      EAST: now,
      SOUTH: now,
      WEST: now,
      NORTH: now,
    });

    // yakuman
    if (detailData.yakumans) {
      const rows: YakumanRow[] = detailData.yakumans.map((y) => ({
        dbId: y.yakumanId ?? null,
        search: '',
        userId: y.memberId,
        yakumanIds: (() => {
          const ids = splitYakumanName(y.yakumanName).map(
            (name) => yakumanData.find((yk) => yk.yakumanName === name)?.id ?? null
          );
          return ids.length > 0 ? ids : [null];
        })(),
        fileId: y.fileId ?? null,
        originalFileId: y.fileId ?? null,
        uploadStatus: 'idle',
      }));

      setYakumanRows(rows);

      setMemo(detailData.yakumans[0]?.yakumanCont ?? '');

      // 기존 미리보기: 새 흐름(fileId)이면 /file-view 로 presigned URL, 옛 흐름은 imageUrl 그대로
      const newFileIds = detailData.yakumans
        .map((y) => y.fileId)
        .filter((id): id is number => !!id);
      const legacyUrls = detailData.yakumans.map((y) => y.imageUrl ?? '');

      if (newFileIds.length > 0) {
        fetchFileViewUrls(newFileIds)
          .then((views) => {
            const urlByFileId = new Map(views.map((v) => [v.fileId, v.url]));
            setHeroImages(
              detailData.yakumans.map((y, i) => {
                if (y.fileId && urlByFileId.has(y.fileId)) {
                  return urlByFileId.get(y.fileId) ?? '';
                }
                return legacyUrls[i];
              })
            );
          })
          .catch(() => setHeroImages(legacyUrls));
      } else {
        setHeroImages(legacyUrls);
      }
    }

    // sanbaeman
    if (detailData.sanbaemans) {
      const rows: SanbaemanRow[] = detailData.sanbaemans.map((s) => {
        const parsed = parseSanbaemanName(s.sanbaemanName ?? '');
        return {
          dbId: s.sanbaemanId ?? null,
          search: '',
          userId: s.memberId,
          furo: parsed.furo,
          selectedYaku: parsed.selectedYaku,
          fileId: s.fileId ?? null,
          originalFileId: s.fileId ?? null,
          uploadStatus: 'idle',
        };
      });

      setSanbaemanRows(rows);

      setSbMemo(detailData.sanbaemans[0]?.sanbaemanCont ?? '');

      const sbNewFileIds = detailData.sanbaemans
        .map((s) => s.fileId)
        .filter((id): id is number => !!id);
      const sbLegacyUrls = detailData.sanbaemans.map((s) => s.imageUrl ?? '');

      if (sbNewFileIds.length > 0) {
        fetchFileViewUrls(sbNewFileIds)
          .then((views) => {
            const urlByFileId = new Map(views.map((v) => [v.fileId, v.url]));
            setSbHeroImages(
              detailData.sanbaemans.map((s, i) => {
                if (s.fileId && urlByFileId.has(s.fileId)) {
                  return urlByFileId.get(s.fileId) ?? '';
                }
                return sbLegacyUrls[i];
              })
            );
          })
          .catch(() => setSbHeroImages(sbLegacyUrls));
      } else {
        setSbHeroImages(sbLegacyUrls);
      }
    }
  }, [detailData, yakumanData]);

  //3자리 입력시 나머지 자리 자동계산 (사용자가 직접 안 만진 자리가 대상)
  useEffect(() => {
    const keys: DirectionKey[] = ['EAST', 'SOUTH', 'WEST', 'NORTH'];

    // 자동계산 대상 = scoreEditTime이 0인 자리 (NORTH 우선, 그다음 E→S→W)
    let autoTarget: DirectionKey | null = null;
    if (scoreEditTime.NORTH === 0) {
      autoTarget = 'NORTH';
    } else {
      for (const k of ['EAST', 'SOUTH', 'WEST'] as DirectionKey[]) {
        if (scoreEditTime[k] === 0) {
          autoTarget = k;
          break;
        }
      }
    }
    if (!autoTarget) return; // 4자리 모두 사용자 지정 → 자동계산 안 함

    // 나머지 3자리가 모두 유효한 숫자인지
    const others = keys.filter((k) => k !== autoTarget);
    for (const k of others) {
      const v = records[k].score;
      if (v === '' || v === '-') return;
      if (Number.isNaN(Number(v))) return;
    }

    const total = others.reduce((sum, k) => sum + Number(records[k].score), 0);
    // refundData는 이미 `turning * 4` (합계 기준) 값이고, tournamentTurning은 단일 turning 값이라 ×4 해야 함
    const refund =
      tournamentStatus === 'Y' && tournamentTurning != null
        ? tournamentTurning * 4
        : Number(refundData) || 0;
    const computed = String(refund - total);

    if (records[autoTarget].score !== computed) {
      const target = autoTarget;
      setRecords((prev) => ({
        ...prev,
        [target]: { ...prev[target], score: computed },
      }));
    }
  }, [
    records.EAST.score,
    records.SOUTH.score,
    records.WEST.score,
    records.NORTH.score,
    refundData,
    tournamentStatus,
    tournamentTurning,
    scoreEditTime,
  ]);

  //닉네임 검색시 닉네임선택
  useEffect(() => {
    let updated = false;

    const newRecords = { ...records };

    (['EAST', 'SOUTH', 'WEST', 'NORTH'] as const).forEach((key) => {
      const row = records[key];
      const users = filteredUsers(row.search);

      if (row.search && users.length > 0) {
        newRecords[key] = {
          ...row,
          userId: users[0].id,
        };
        updated = true;
      }
    });

    if (updated) {
      setRecords(newRecords);
    }
  }, [records.EAST.search, records.SOUTH.search, records.WEST.search, records.NORTH.search]);

  //역만 닉네임 검색시 닉네임선택
  const yakumanSearchKey = yakumanRows.map((r) => r.search).join('|');
  useEffect(() => {
    let updated = false;
    const newRows = yakumanRows.map((row) => {
      const users = filteredUsers(row.search);
      if (row.search && users.length > 0) {
        updated = true;
        return { ...row, userId: users[0].id };
      }
      return row;
    });
    if (updated) {
      setYakumanRows(newRows);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yakumanSearchKey]);

  //삼배만 닉네임 검색시 닉네임선택
  const sanbaemanSearchKey = sanbaemanRows.map((r) => r.search).join('|');
  useEffect(() => {
    let updated = false;
    const newRows = sanbaemanRows.map((row) => {
      const users = filteredUsers(row.search);
      if (row.search && users.length > 0) {
        updated = true;
        return { ...row, userId: users[0].id };
      }
      return row;
    });
    if (updated) {
      setSanbaemanRows(newRows);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sanbaemanSearchKey]);

  // 역만 행 추가 시 새 행으로 부드럽게 스크롤
  useEffect(() => {
    if (!pendingYakumanScroll.current) return;
    pendingYakumanScroll.current = false;
    lastYakumanRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [yakumanRows.length]);

  // 삼배만 행 추가 시 새 행으로 부드럽게 스크롤
  useEffect(() => {
    if (!pendingSanbaemanScroll.current) return;
    pendingSanbaemanScroll.current = false;
    lastSanbaemanRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [sanbaemanRows.length]);

  return (
    <Wrapper>
      <TableBox>
        {/* 장 선택 */}
        <Top>
          <TopGroup>
            <FieldsWrapper>
              <Field className="top">
                <label>국 길이</label>
                <select value={leader} onChange={(e) => setLeader(e.target.value)}>
                  <option value="">선택</option>
                  {LEADER_POSITIONS.map((pos) => (
                    <option key={pos.value} value={pos.value}>
                      {pos.label}
                    </option>
                  ))}
                </select>
              </Field>
            </FieldsWrapper>
          </TopGroup>
        </Top>
        {detailId && (
          <WriteCroup>
            <FieldsWrapper>
              <Field className="memo">
                <label>수정사유</label>
                <textarea
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="수정사유를 입력해주세요."
                  rows={5}
                />
              </Field>
            </FieldsWrapper>
          </WriteCroup>
        )}

        {/* 동서남북 입력 */}
        <ResetRow>
          <ResetButton
            type="button"
            tabIndex={-1}
            disabled={!Object.values(records).some((r) => r.userId != null)}
            onMouseDown={(e) => e.preventDefault()}
            onTouchStart={(e) => e.preventDefault()}
            onClick={handleResetNicknames}
          >
            닉네임 초기화
          </ResetButton>
        </ResetRow>
        <RecordGrid>
        {DIRECTIONS.map(({ key, label, color }) => {
          const row = records[key];
          const users = filteredUsers(row.search);

          return (
            <Center key={key} $color={color} $record>
              <h4>{label}</h4>
              <WriteCroup className="record-form">
                <FieldsWrapper className="record-fields">
                  <Field className="search">
                    <label>닉네임 검색</label>
                    <input
                      ref={(el) => {
                        searchRefs.current[key] = el;
                      }}
                      enterKeyHint={key === 'NORTH' ? 'done' : 'next'}
                      value={row.search}
                      onChange={(e) =>
                        setRecords((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], search: e.target.value },
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          focusNextField(searchRefs, key, e.currentTarget);
                        }
                      }}
                    />
                  </Field>
                  <Field className="user">
                    <label>닉네임</label>
                    <select
                      value={row.userId ?? ''}
                      onChange={(e) =>
                        setRecords((prev) => ({
                          ...prev,
                          [key]: {
                            ...prev[key],
                            userId: e.target.value ? Number(e.target.value) : null,
                          },
                        }))
                      }
                    >
                      <option value="">선택</option>
                      {users?.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nickName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field className="score">
                    <ScoreLabelRow>
                      <label>점수</label>
                      <SignButton
                        type="button"
                        aria-label="부호 변경"
                        tabIndex={-1}
                        onMouseDown={(e) => e.preventDefault()}
                        onTouchStart={(e) => e.preventDefault()}
                        onClick={() => {
                          const v = records[key].score;
                          if (v === '0') return;
                          const next = v === ''
                            ? '-'
                            : v.startsWith('-')
                            ? v.slice(1)
                            : '-' + v;
                          setRecords((prev) => ({
                            ...prev,
                            [key]: { ...prev[key], score: next },
                          }));
                          markScoreEdited(key, next);
                        }}
                      >
                        ±
                      </SignButton>
                    </ScoreLabelRow>
                    <input
                      ref={(el) => {
                        scoreRefs.current[key] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      enterKeyHint={key === 'NORTH' ? 'done' : 'next'}
                      value={row.score}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (!/^-?\d*$/.test(v)) return;
                        setRecords((prev) => ({
                          ...prev,
                          [key]: {
                            ...prev[key],
                            score: v,
                          },
                        }));
                        markScoreEdited(key, v);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          focusNextField(scoreRefs, key, e.currentTarget);
                        }
                      }}
                    />
                  </Field>
                </FieldsWrapper>
              </WriteCroup>
            </Center>
          );
        })}
        </RecordGrid>

        {selectableRecentNicks.length > 0 && (
          <RecentSection>
            <RecentTitle>최근 입력 닉네임</RecentTitle>
            <RecentChipList>
              {selectableRecentNicks.map((m) => {
                const seated = Object.values(records).some(
                  (r) => r.userId === m.id
                );
                return (
                  <RecentChip
                    key={m.id}
                    type="button"
                    tabIndex={-1}
                    disabled={seated}
                    onMouseDown={(e) => e.preventDefault()}
                    onTouchStart={(e) => e.preventDefault()}
                    onClick={() => handleRecentPick(m.id)}
                  >
                    {m.nickName}
                  </RecentChip>
                );
              })}
            </RecentChipList>
          </RecentSection>
        )}

        <BottomActions>
          <AddGroup>
            <PlusButton
              onClick={() => {
                pendingYakumanScroll.current = true;
                setYakumanRows((prev) => [
                  ...prev,
                  {
                    dbId: null,
                    search: '',
                    userId: null,
                    yakumanIds: [null],
                    fileId: null,
                    originalFileId: null,
                    uploadStatus: 'idle',
                  },
                ]);
              }}
            >
              <Plus weight="bold" />
              역만 추가
            </PlusButton>
            <SbPlusButton
              onClick={() => {
                pendingSanbaemanScroll.current = true;
                setSanbaemanRows((prev) => [
                  ...prev,
                  {
                    dbId: null,
                    search: '',
                    userId: null,
                    furo: false,
                    selectedYaku: {},
                    fileId: null,
                    originalFileId: null,
                    uploadStatus: 'idle',
                  },
                ]);
              }}
            >
              <Plus weight="bold" />
              삼배만 추가
            </SbPlusButton>
          </AddGroup>
          <SaveButton onClick={handleSubmit}>
            <Check weight="bold" />
            저장
          </SaveButton>
        </BottomActions>
        {yakumanRows.map((row, idx) => {
          const users = !row.search
            ? recordUser
            : recordUser.filter((u) => u.nickName.toLowerCase().includes(row.search.toLowerCase()));

          const inputId = `yakuman-file-${idx}`;

          return (
            <Center
              key={`yakuman-${idx}`}
              $color="#f3f3f3"
              ref={idx === yakumanRows.length - 1 ? lastYakumanRef : undefined}
            >
              <ActionsRow>
                <MeButton
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onTouchStart={(e) => e.preventDefault()}
                  onClick={() => handleSelfFillYakuman(idx)}
                >
                  내 닉네임
                </MeButton>
                <Button
                  onClick={() => {
                    setYakumanRows((prev) => prev.filter((_, i) => i !== idx));
                    setHeroImages((prev) => prev.filter((_, i) => i !== idx));
                  }}
                >
                  <TrashSimple weight="bold" />
                </Button>
              </ActionsRow>
              <WriteCroup>
                <FieldsWrapper>
                  {/* 닉네임 검색 */}
                  <Field className="search">
                    <label>닉네임 검색</label>
                    <input
                      value={row.search}
                      onChange={(e) =>
                        setYakumanRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, search: e.target.value } : r))
                        )
                      }
                      placeholder="검색"
                    />
                  </Field>

                  {/* 닉네임 */}
                  <Field className="user">
                    <label>닉네임</label>
                    <select
                      value={row.userId ?? ''}
                      onChange={(e) =>
                        setYakumanRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, userId: e.target.value ? Number(e.target.value) : null }
                              : r
                          )
                        )
                      }
                    >
                      <option value="">선택</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nickName}
                        </option>
                      ))}
                    </select>
                  </Field>

                  {/* 역만 — 겹친 역만(대삼원 + 자일색 등)은 칸을 더해 한 건으로 저장 */}
                  {row.yakumanIds.map((selectedId, slot) => (
                    <Field className="user" key={`yakuman-${idx}-${slot}`}>
                      <label>
                        {slot === 0 ? '역만' : `겹친 역만 ${slot + 1}`}
                        {slot > 0 && (
                          <StackRemove
                            type="button"
                            onClick={() =>
                              setYakumanRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, yakumanIds: r.yakumanIds.filter((_, k) => k !== slot) }
                                    : r
                                )
                              )
                            }
                          >
                            빼기
                          </StackRemove>
                        )}
                      </label>
                      <select
                        value={selectedId ?? ''}
                        onChange={(e) =>
                          setYakumanIdAt(idx, slot, e.target.value ? Number(e.target.value) : null)
                        }
                      >
                        <option value="">선택</option>
                        {[...yakumanData]
                          .sort((a, b) => a.orders - b.orders)
                          // 같은 화료의 다른 칸에서 이미 고른 역만은 빼고 보여준다
                          .filter(
                            (y) => y.id === selectedId || !row.yakumanIds.includes(y.id)
                          )
                          .map((y) => (
                            <option key={y.id} value={y.id}>
                              {y.yakumanName}
                            </option>
                          ))}
                      </select>
                    </Field>
                  ))}
                  {row.yakumanIds[0] && row.yakumanIds.length < yakumanData.length && (
                    <StackAddButton
                      type="button"
                      onClick={() =>
                        setYakumanRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, yakumanIds: [...r.yakumanIds, null] } : r
                          )
                        )
                      }
                    >
                      <Plus weight="bold" />
                      역만 겹침
                    </StackAddButton>
                  )}
                </FieldsWrapper>
              </WriteCroup>
              <ImageOverlay>
                {heroImages[idx] && <Img src={heroImages[idx]} alt="상단 이미지" />}

                <UploadLabel htmlFor={inputId}>
                  <h5>이미지 첨부</h5>
                  <span>드래그하거나 클릭하세요.</span>
                </UploadLabel>

                <HiddenInput
                  id={inputId}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    if (file) handleImageChange(idx, file);
                  }}
                />
              </ImageOverlay>

              {/*<label>증빙 파일</label>*/}
              {/*<input*/}
              {/*  type="file"*/}
              {/*  accept="image/*,.pdf"*/}
              {/*  onChange={(e) =>*/}
              {/*    setYakumanRows(prev =>*/}
              {/*      prev.map((r, i) =>*/}
              {/*        i === idx*/}
              {/*          ? { ...r, file: e.target.files?.[0] ?? null }*/}
              {/*          : r*/}
              {/*      )*/}
              {/*    )*/}
              {/*  }*/}
              {/*/>*/}
            </Center>
          );
        })}
        {yakumanRows.length > 0 && (
          <WriteCroup>
            <FieldsWrapper>
              <Field className="memo">
                <label>비고</label>
                <textarea
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="예) 동 1국 진하친 이지금 사암각 단기 론 오름 -진하쏘임"
                  rows={5}
                />
              </Field>
            </FieldsWrapper>
          </WriteCroup>
        )}

        {sanbaemanRows.map((row, idx) => {
          const users = !row.search
            ? recordUser
            : recordUser.filter((u) => u.nickName.toLowerCase().includes(row.search.toLowerCase()));

          const inputId = `sanbaeman-file-${idx}`;
          const han = computeHan(row.furo, row.selectedYaku);
          const conflictKeys = getConflicts(row.selectedYaku);
          const conflictLabels = YAKU_OPTIONS.filter((y) => conflictKeys.has(y.key)).map(
            (y) => y.label
          );

          return (
            <Center
              key={`sanbaeman-${idx}`}
              $color="#f3f3f3"
              ref={idx === sanbaemanRows.length - 1 ? lastSanbaemanRef : undefined}
            >
              <ActionsRow>
                <MeButton
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onTouchStart={(e) => e.preventDefault()}
                  onClick={() => handleSelfFillSanbaeman(idx)}
                >
                  내 닉네임
                </MeButton>
                <Button
                  onClick={() => {
                    setSanbaemanRows((prev) => prev.filter((_, i) => i !== idx));
                    setSbHeroImages((prev) => prev.filter((_, i) => i !== idx));
                  }}
                >
                  <TrashSimple weight="bold" />
                </Button>
              </ActionsRow>
              <WriteCroup>
                <FieldsWrapper>
                  {/* 닉네임 검색 */}
                  <Field className="search">
                    <label>닉네임 검색</label>
                    <input
                      value={row.search}
                      onChange={(e) =>
                        setSanbaemanRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, search: e.target.value } : r))
                        )
                      }
                      placeholder="검색"
                    />
                  </Field>

                  {/* 닉네임 */}
                  <Field className="user">
                    <label>닉네임</label>
                    <select
                      value={row.userId ?? ''}
                      onChange={(e) =>
                        setSanbaemanRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, userId: e.target.value ? Number(e.target.value) : null }
                              : r
                          )
                        )
                      }
                    >
                      <option value="">선택</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nickName}
                        </option>
                      ))}
                    </select>
                  </Field>

                </FieldsWrapper>
              </WriteCroup>
              {/* 삼배만 구성 역 (복수 선택) */}
              <WriteCroup>
                <FieldsWrapper>
                  <Field className="memo">
                    <YakuHeader>
                      <YakuHeaderLeft>
                        <label>역 (복수 선택)</label>
                        <HanBadge $reached={han >= 11 && han <= 12}>
                          {han}판 · {hanGradeLabel(han)}
                        </HanBadge>
                        {conflictLabels.length > 0 && (
                          <ConflictText>조합 확인 필요: {conflictLabels.join(', ')}</ConflictText>
                        )}
                      </YakuHeaderLeft>
                      <MenzenToggle>
                        <button
                          type="button"
                          className={!row.furo ? 'active' : ''}
                          onClick={() =>
                            setSanbaemanRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, furo: false } : r))
                            )
                          }
                        >
                          멘젠
                        </button>
                        <button
                          type="button"
                          className={row.furo ? 'active' : ''}
                          onClick={() =>
                            setSanbaemanRows((prev) =>
                              prev.map((r, i) => {
                                if (i !== idx) return r;
                                // 후로 전환 시 멘젠 전용 역 자동 해제
                                const next = { ...r.selectedYaku };
                                YAKU_OPTIONS.forEach((y) => {
                                  if (y.menzenOnly) delete next[y.key];
                                });
                                return { ...r, furo: true, selectedYaku: next };
                              })
                            )
                          }
                        >
                          후로
                        </button>
                      </MenzenToggle>
                    </YakuHeader>
                    <YakuBox>
                      {YAKU_OPTIONS.map((y) => {
                        const selected = row.selectedYaku[y.key] != null;
                        const disabled = row.furo && !!y.menzenOnly;
                        return (
                          <YakuChip
                            key={y.key}
                            $active={selected}
                            $disabled={disabled}
                            $conflict={conflictKeys.has(y.key)}
                            onClick={() => {
                              if (disabled) return;
                              setSanbaemanRows((prev) =>
                                prev.map((r, i) => {
                                  if (i !== idx) return r;
                                  const next = { ...r.selectedYaku };
                                  if (next[y.key] != null) delete next[y.key];
                                  else next[y.key] = 1;
                                  return { ...r, selectedYaku: next };
                                })
                              );
                            }}
                          >
                            {y.label}
                            {selected && y.hasCount && (
                              <Stepper onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSanbaemanRows((prev) =>
                                      prev.map((r, i) =>
                                        i === idx
                                          ? {
                                              ...r,
                                              selectedYaku: {
                                                ...r.selectedYaku,
                                                [y.key]: Math.max(1, (r.selectedYaku[y.key] ?? 1) - 1),
                                              },
                                            }
                                          : r
                                      )
                                    )
                                  }
                                >
                                  −
                                </button>
                                <span>{row.selectedYaku[y.key]}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSanbaemanRows((prev) =>
                                      prev.map((r, i) =>
                                        i === idx
                                          ? {
                                              ...r,
                                              selectedYaku: {
                                                ...r.selectedYaku,
                                                [y.key]: (r.selectedYaku[y.key] ?? 1) + 1,
                                              },
                                            }
                                          : r
                                      )
                                    )
                                  }
                                >
                                  +
                                </button>
                              </Stepper>
                            )}
                          </YakuChip>
                        );
                      })}
                    </YakuBox>
                  </Field>
                </FieldsWrapper>
              </WriteCroup>
              <ImageOverlay>
                {sbHeroImages[idx] && <Img src={sbHeroImages[idx]} alt="상단 이미지" />}

                <UploadLabel htmlFor={inputId}>
                  <h5>이미지 첨부</h5>
                  <span>드래그하거나 클릭하세요.</span>
                </UploadLabel>

                <HiddenInput
                  id={inputId}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    if (file) handleSanbaemanImageChange(idx, file);
                  }}
                />
              </ImageOverlay>
            </Center>
          );
        })}
        {sanbaemanRows.length > 0 && (
          <WriteCroup>
            <FieldsWrapper>
              <Field className="memo">
                <label>비고</label>
                <textarea
                  value={sbMemo}
                  onChange={(e) => setSbMemo(e.target.value)}
                  placeholder="예) 남 2국 진하친 청일색 멘젠쯔모 삼배만"
                  rows={5}
                />
              </Field>
            </FieldsWrapper>
          </WriteCroup>
        )}
      </TableBox>
    </Wrapper>
  );
}

const Wrapper = styled.div`
  display: flex;
  max-width: 1500px;
  min-width: 1280px;
  min-height: 600px;
  height: 100%;
  margin: 0 auto;
  flex-direction: column;
  gap: 36px;

  @media ${({ theme }) => theme.device.tablet} {
    width: 100vw;
    max-width: 100%;
    min-width: 100%;
    min-height: unset;
  }
`;

const Hero = styled.section`
  position: relative;
  width: 100%;
  height: 160px;
  overflow: hidden;

  @media ${({ theme }) => theme.device.mobile} {
    height: 120px;
  }
`;

const HeroBg = styled.div`
  position: absolute;
  inset: 0;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;

    filter: blur(3px);
    transform: scale(1);
  }
`;

const FixedDarkOverlay = styled.div`
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.2);
  z-index: 0;
`;

const HeroOverlay = styled(motion.div)`
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.25);
`;

const HeroContent = styled.div`
  position: relative;
  z-index: 2;

  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 10px;

  text-align: center;
  color: ${({ theme }) => theme.colors.whiteColor};

  h1 {
    font-size: ${({ theme }) => theme.desktop.sizes.titleSize};
    font-weight: 800;
    @media ${({ theme }) => theme.device.mobile} {
      font-size: ${({ theme }) => theme.mobile.sizes.titleSize};
    }
  }

  span {
    font-size: ${({ theme }) => theme.desktop.sizes.xl};
    font-weight: 600;
    opacity: 0.8;

    @media ${({ theme }) => theme.device.mobile} {
      font-size: ${({ theme }) => theme.mobile.sizes.xl};
    }
  }
`;

const TableBox = styled.div`
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 24px;
  padding: 24px 8px;
  max-width: 800px;
  margin: 0 auto;

  @media ${({ theme }) => theme.device.mobile} {
    gap: 6px;
    padding: 8px 4px;
  }

  select {
    border: none;
    width: 100%;
    padding: 8px 4px;
    text-align: center;
    font-size: ${({ theme }) => theme.desktop.sizes.sm};
    outline: none;
    color: ${({ theme }) => theme.colors.inputColor};
    background: ${({ theme }) => theme.colors.whiteColor};
    border-radius: 4px;
    cursor: pointer;

    @media ${({ theme }) => theme.device.mobile} {
      font-size: 16px;
      padding: 8px 6px;
    }
  }
`;

const BottomActions = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  gap: 12px;
`;

const SaveButton = styled.button`
  display: flex;
  width: 100px;
  gap: 6px;
  justify-content: center;
  align-items: center;
  padding: 8px;
  background-color: ${({ theme }) => theme.colors.writeBgColor};
  color: ${({ theme }) => theme.colors.whiteColor};
  font-size: ${({ theme }) => theme.desktop.sizes.sm};
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-weight: 600;

  &:hover {
    opacity: 0.85;
  }

  svg {
    width: 14px;
    height: 14px;
  }

  @media ${({ theme }) => theme.device.mobile} {
    width: auto;
    padding: 8px 14px;
    font-size: ${({ theme }) => theme.mobile.sizes.md};
  }
`;

const AddGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;

  @media ${({ theme }) => theme.device.mobile} {
    gap: 8px;
  }
`;

const PlusButton = styled.button`
  display: flex;
  width: 100px;
  gap: 6px;
  justify-content: center;
  align-items: center;
  padding: 8px;
  background-color: #415b9c;
  color: ${({ theme }) => theme.colors.whiteColor};
  font-size: ${({ theme }) => theme.desktop.sizes.sm};
  border: none;
  border-radius: 4px;
  cursor: pointer;

  &:hover {
    opacity: 0.8;
  }

  svg {
    width: 14px;
    height: 14px;
  }

  @media ${({ theme }) => theme.device.mobile} {
    width: auto;
    padding: 8px 14px;
    font-size: ${({ theme }) => theme.mobile.sizes.md};
  }
`;

const SbPlusButton = styled(PlusButton)`
  background-color: #8e6fb5;
`;

const Top = styled.section`
  display: flex;
  width: 100%;
  position: relative;
  justify-content: space-between;
  align-items: center;
  padding: 24px 0;

  @media ${({ theme }) => theme.device.mobile} {
    padding: 12px 4px;
  }

  &::before {
    content: '';
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: 2px;
    background: ${({ theme }) => theme.colors.lineColor};
  }

  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 0;
    width: 32px;
    height: 2px;
    background: ${({ theme }) => theme.colors.blackColor};
  }
`;

const TopGroup = styled.div`
  display: flex;
  background-color: transparent;
  flex: 1;
  gap: 8px;
  align-items: center;
  padding: 4px 6px;
  border: none;
  border-radius: 4px;
  flex-wrap: nowrap;
  max-width: 240px;

  @media ${({ theme }) => theme.device.mobile} {
    width: 100%;
  }

  label {
    font-size: ${({ theme }) => theme.desktop.sizes.xs};
    color: ${({ theme }) => theme.colors.inputColor};
    font-weight: 600;
    padding: 4px;
    text-align: left;
  }

  select {
    text-align: left;
    border: 1px solid ${({ theme }) => theme.colors.lineColor};
  }
`;

const RecordGrid = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;

  @media ${({ theme }) => theme.device.mobile} {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
`;

const Center = styled.section<{ $color: string; $record?: boolean }>`
  display: inline-flex;
  flex-direction: column;
  width: 100%;
  overflow: hidden;
  text-align: center;
  align-items: center;
  background-color: ${({ theme }) => theme.colors.recordBgColor};
  border-radius: 4px;

  button {
    background-color: #d9625e;
    margin: 24px 24px 24px auto;

    @media ${({ theme }) => theme.device.mobile} {
      margin: 12px 12px 12px auto;
    }
  }

  h4 {
    display: inline-flex;
    font-size: ${({ theme }) => theme.desktop.sizes.h4Size};
    font-weight: 600;
    color: ${({ theme }) => theme.colors.blackColor};
    padding: 20px 8px;
    border-radius: 50%;

    @media ${({ theme }) => theme.device.mobile} {
      font-size: ${({ theme }) => theme.mobile.sizes.h4Size};
      padding: 6px 8px;
    }
  }

  ${({ $record }) =>
    $record
      ? `
    @media (max-width: 767px) {
      align-items: stretch;

      h4 {
        justify-content: center;
        padding: 8px 4px 2px;
        font-size: 15px;
      }


      .record-form {
        padding: 6px;
      }

      .record-fields {
        gap: 6px;
      }
    }
  `
      : ''}
`;
const FieldsWrapper = styled.div`
  display: flex;
  gap: 12px;
  width: 100%;
  align-items: center;
  flex: 1;
  overflow-x: auto;
  flex-wrap: nowrap;
  overflow-y: hidden;

  @media ${({ theme }) => theme.device.mobile} {
    flex-wrap: wrap;
    overflow-x: visible;
    gap: 8px;
  }
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  flex-shrink: 0;

  &.memo {
    width: 100%;
  }

  &.top {
    width: 100%;
  }

  &.search {
    flex: 2;
  }

  &.user {
    flex: 2;
  }

  &.score {
    flex: 1;
  }

  @media ${({ theme }) => theme.device.mobile} {
    &.search,
    &.user {
      flex: 1 1 calc(50% - 4px);
      min-width: 0;
    }

    &.score {
      flex: 1 1 100%;
    }
  }
`;

const ScoreLabelRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const SignButton = styled.button`
  display: none;

  @media ${({ theme }) => theme.device.mobile} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 20px;
    min-width: 28px;
    padding: 0 8px;
    background-color: ${({ theme }) => theme.colors.writeBgColor};
    border: none;
    border-radius: 4px;
    font-weight: 600;
    font-size: 12px;
    line-height: 1;
    color: ${({ theme }) => theme.colors.whiteColor};
    cursor: pointer;

    &:hover {
      opacity: 0.85;
    }
  }
`;

const WriteCroup = styled.div`
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-radius: 4px;
  flex-wrap: nowrap;

  @media ${({ theme }) => theme.device.mobile} {
    width: 100%;
    padding: 4px 8px;
    flex-wrap: wrap;
  }

  label {
    font-size: ${({ theme }) => theme.desktop.sizes.xs};
    color: ${({ theme }) => theme.colors.grayColor};
    font-weight: 600;
    padding: 4px 4px;
    text-align: left;
  }

  input {
    border: none;
    width: 100%;
    padding: 8px 4px;
    text-align: center;
    font-size: ${({ theme }) => theme.desktop.sizes.sm};
    outline: none;
    color: ${({ theme }) => theme.colors.inputColor};
    background: ${({ theme }) => theme.colors.whiteColor};
    border-radius: 4px;

    &::placeholder {
      color: ${({ theme }) => theme.colors.softColor};
    }

    @media ${({ theme }) => theme.device.mobile} {
      font-size: 16px;
      padding: 8px 6px;
    }
  }

  textarea {
    border: 1px solid ${({ theme }) => theme.colors.lineColor};
    width: 100%;
    resize: none;
    padding: 8px 12px;
    text-align: left;
    font-size: ${({ theme }) => theme.desktop.sizes.sm};
    outline: none;
    color: ${({ theme }) => theme.colors.inputColor};
    background: ${({ theme }) => theme.colors.whiteColor};
    border-radius: 4px;

    &::placeholder {
      color: ${({ theme }) => theme.colors.grayColor};
    }
  }
`;

const MeButton = styled.button`
  && {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background-color: #4f7cac;
    color: ${({ theme }) => theme.colors.whiteColor};
    border: none;
    border-radius: 4px;
    padding: 6px 12px;
    font-size: ${({ theme }) => theme.desktop.sizes.xs};
    font-weight: 600;
    cursor: pointer;
    box-shadow: 1px 2px 4px rgba(0, 0, 0, 0.15);

    @media ${({ theme }) => theme.device.mobile} {
      font-size: ${({ theme }) => theme.mobile.sizes.xs};
      padding: 6px 10px;
    }
  }

  &&:hover {
    opacity: 0.85;
  }
`;

const StackAddButton = styled.button`
  && {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    align-self: flex-end;
    background-color: ${({ theme }) => theme.colors.whiteColor};
    color: #4f7cac;
    border: 1px dashed #4f7cac;
    border-radius: 4px;
    padding: 8px 12px;
    font-size: ${({ theme }) => theme.desktop.sizes.xs};
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;

    @media ${({ theme }) => theme.device.mobile} {
      font-size: ${({ theme }) => theme.mobile.sizes.xs};
    }
  }

  &&:hover {
    opacity: 0.85;
  }
`;

const StackRemove = styled.button`
  && {
    margin-left: 6px;
    padding: 0 6px;
    background: none;
    border: none;
    color: #c0392b;
    font-size: 12px;
    text-decoration: underline;
    cursor: pointer;
  }
`;

const ActionsRow = styled.div`
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px 0;

  @media ${({ theme }) => theme.device.mobile} {
    padding: 4px 12px 0;
  }

  && > button {
    margin: 0;
  }
`;

const RecentSection = styled.section`
  width: 100%;
  margin-top: 8px;
  padding: 16px;
  background-color: #f6f7f9;
  border: 1px solid #e6e8ec;
  border-radius: 12px;

  @media ${({ theme }) => theme.device.mobile} {
    padding: 10px 12px;
    margin-top: 4px;
  }
`;

const RecentTitle = styled.h4`
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.blackColor};

  @media ${({ theme }) => theme.device.mobile} {
    margin-bottom: 8px;
    font-size: 13px;
  }
`;

const RecentChipList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const RecentChip = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 8px 14px;
  background-color: ${({ theme }) => theme.colors.whiteColor};
  color: #4f7cac;
  border: 1px solid #cdd6e0;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s, opacity 0.15s;

  &:hover {
    background-color: #eef3f8;
  }

  &:disabled {
    opacity: 0.4;
    cursor: default;
    background-color: ${({ theme }) => theme.colors.whiteColor};
  }

  @media ${({ theme }) => theme.device.mobile} {
    padding: 9px 13px;
    font-size: 14px;
  }
`;

const ResetRow = styled.div`
  display: flex;
  justify-content: flex-end;
  width: 100%;
  margin-bottom: 4px;
`;

const ResetButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px 12px;
  background-color: transparent;
  color: #b34747;
  border: 1px solid #e0b4b4;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s, opacity 0.15s;

  &:hover {
    background-color: #fbeeee;
  }

  &:disabled {
    opacity: 0.4;
    cursor: default;
    background-color: transparent;
  }

  @media ${({ theme }) => theme.device.mobile} {
    padding: 7px 12px;
    font-size: 13px;
  }
`;

const Button = styled.button`
  display: flex;
  align-items: center;
  width: 32px;
  height: 32px;
  padding: 8px;
  background-color: ${({ theme }) => theme.colors.writeBgColor};
  color: ${({ theme }) => theme.colors.whiteColor};
  font-size: ${({ theme }) => theme.desktop.sizes.sm};
  border: none;
  border-radius: 999px;
  cursor: pointer;
  box-shadow: 2px 4px 2px rgba(0, 0, 0, 0.2);

  &:hover {
    opacity: 0.8;
  }

  svg {
    width: 16px;
    height: 16px;
  }
`;

const ImageOverlay = styled.div`
  display: flex;
  width: 95%;
  margin: 12px 0 24px 0;
  height: 200px;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.border};
  transition: background 0.25s ease;
  border-radius: 4px;

  @media ${({ theme }) => theme.device.mobile} {
    height: 140px;
    margin: 8px 0 16px 0;
  }
`;

const UploadLabel = styled.label`
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 16px;
  border-radius: 12px;
  border: 1px dashed rgba(255, 255, 255, 0.9);
  background: rgba(0, 0, 0, 0.24);
  backdrop-filter: blur(6px);
  cursor: pointer;
  font-size: ${({ theme }) => theme.desktop.sizes.xl};

  @media ${({ theme }) => theme.device.mobile} {
    font-size: ${({ theme }) => theme.mobile.sizes.xl};
  }

  h5 {
    color: ${({ theme }) => theme.colors.whiteColor};
    font-size: ${({ theme }) => theme.desktop.sizes.h5Size};
    font-weight: 500;

    @media ${({ theme }) => theme.device.mobile} {
      font-size: ${({ theme }) => theme.mobile.sizes.h5Size};
    }
  }

  span {
    color: ${({ theme }) => theme.colors.whiteColor};
    font-size: ${({ theme }) => theme.desktop.sizes.xl};
    font-weight: 400;

    @media ${({ theme }) => theme.device.mobile} {
      font-size: ${({ theme }) => theme.mobile.sizes.xl};
    }
  }

  &:hover {
    background: rgba(0, 0, 0, 0.2);
  }
`;

const HiddenInput = styled.input`
  display: none;
`;

const Img = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
`;

const YakuHeader = styled.div`
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
`;

const YakuHeaderLeft = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 10px;
`;

const HanBadge = styled.span<{ $reached: boolean }>`
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: ${({ theme }) => theme.desktop.sizes.xs};
  font-weight: 700;
  background: ${({ $reached }) => ($reached ? '#8e6fb5' : '#ececec')};
  color: ${({ $reached }) => ($reached ? '#ffffff' : '#666')};
`;

const MenzenToggle = styled.div`
  display: inline-flex;
  background: #333;
  border-radius: 24px;
  padding: 3px;

  && button {
    margin: 0;
    padding: 4px 12px;
    border: none;
    background: transparent;
    color: #ffffff;
    border-radius: 24px;
    font-size: ${({ theme }) => theme.desktop.sizes.xs};
    cursor: pointer;
    box-shadow: none;

    &.active {
      background: #ffffff;
      color: #1d1d1f;
    }
  }
`;

const YakuBox = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
  padding: 8px 0 4px;
`;

const YakuChip = styled.div<{ $active: boolean; $disabled?: boolean; $conflict?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
  opacity: ${({ $disabled }) => ($disabled ? 0.35 : 1)};
  user-select: none;
  font-size: ${({ theme }) => theme.desktop.sizes.sm};
  border: 1px solid
    ${({ $active, $conflict, theme }) =>
      $conflict ? '#d9625e' : $active ? '#8e6fb5' : theme.colors.lineColor};
  box-shadow: ${({ $conflict }) => ($conflict ? '0 0 0 1px #d9625e inset' : 'none')};
  background: ${({ $active }) => ($active ? '#8e6fb5' : '#ffffff')};
  color: ${({ $active, theme }) => ($active ? '#ffffff' : theme.colors.inputColor)};
  transition: all 0.15s ease;

  @media ${({ theme }) => theme.device.mobile} {
    font-size: 14px;
    padding: 6px 10px;
  }
`;

const ConflictText = styled.span`
  font-size: ${({ theme }) => theme.desktop.sizes.xs};
  font-weight: 600;
  color: #d9625e;
`;

const Stepper = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;

  span {
    min-width: 12px;
    text-align: center;
    font-weight: 600;
  }

  && button {
    margin: 0;
    width: 18px;
    height: 18px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: none;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.25);
    color: #ffffff;
    font-size: 13px;
    line-height: 1;
    cursor: pointer;
    box-shadow: none;
  }
`;
