# 모드별 개발과 AI 협업

공통 화면은 공유하되 **모드 화면, 영상 분석, 점수 정책, 시간 집계, 표시 컴포넌트**를 분리합니다. 모든 화면을 복제하면 카메라·타이머 수정이 누락되기 쉽고, 한 파일에 모든 모드를 두면 서로 다른 작업도 같은 파일에서 충돌합니다. 공유할 것은 같은 책임이며, 모드별로 달라질 규칙은 각 모듈이 소유합니다.

```mermaid
flowchart TD
  Home[Dashboard: 상체·키보드 카드] --> Shared[ModeCards / SessionActions / useSessionControls / Metric]
  App[AppLayout] --> Runtime[MonitoringProvider: 두 세션 상태와 런타임]
  Runtime --> Monitor[PostureMonitor: 카메라·모델 연결]
  Runtime --> Eye[EyeMonitor: 같은 영상의 깜빡임]
  Runtime --> Keys[KeyboardMonitor: 별도 카메라·분석기]
  Runtime --> Shared
  Monitor --> Geometry[calibration / observation: 관측값]
  Geometry --> Eval[evaluation: 시간 평균·습관 집계]
  Policy[모드별 정책] --> Score[scoring: 유사도 산식]
  Score --> Eval
  Eval --> Snapshot[monitorTypes: 화면 계약]
  Snapshot --> Metrics[PostureMetrics: 숫자·설명 표시]
```

## 수정할 파일을 먼저 고르기

| 작업 | 담당 경로 | 검증 |
| --- | --- | --- |
| 목 점수(거북목 모델 E19) | 정책 `front/src/features/posture/modes/turtle.ts`, 모델 실행·보정 `front/src/features/posture/e19/`, 모델 패키지 `front/public/models/fhp-e19`와 CVA 환산표 `front/src/features/posture/e19/cva_map.json`(둘 다 숫자 변경 금지) | `e19-runtime.test.mjs`, `fhp-e19-parity.test.mjs`(fixtures는 Git 제외) |
| 좌우 균형 점수(2026-11-25, 어깨 점수를 대신함) | `front/src/features/posture/modes/balance.ts` | `posture-balance.test.mjs` |
| 기준 수집·좌표 정의 | `front/src/features/posture/calibration.ts`, `observation.ts` | 수집/관측 회귀 검사, 실제 촬영 검증 |
| 시간 평균·연속 관찰·기준 이탈 | `front/src/features/posture/evaluation.ts` | `posture-evaluation.test.mjs` |
| 점수·습관 카드의 문구·디자인 | `front/src/features/posture/PostureMetrics.tsx`, 카메라 화면 안내 띠 `CameraGuidance.tsx`·`guidance.ts`(공통 띠 `features/session/GuidanceBand.tsx`) | `posture-metrics.test.mjs`, `session-ui.test.mjs`, 실제 화면 확인 |
| 홈 시작·일시정지·재수집 | `front/src/features/session/MonitoringProvider.tsx`(카메라 설정 창의 기준/위치 다시 잡기 포함), `SessionActions.tsx`, `front/src/features/dashboard/ModeCards.tsx` | 두 모드 독립 상태, 이동 시 유지, 중지 시 해제 |
| 카메라·모델 연결 | `front/src/components/PostureMonitor.tsx`, `front/src/hooks/` | 생명주기 검사와 실기기 검증 |
| 공통 틀·타이머·장치 선택 | `front/src/features/session/` | 목·좌우 균형·키보드 화면 모두 확인 |

모드별 상세 화면(`LearningSession.tsx`)은 2026-11-21에 없앴습니다. 새 모드는 홈 카드(`ModeCards.tsx`)와 `MonitoringProvider`에 연결합니다. 현재 목·좌우 균형은 같은 카메라·랜드마크 추론과 상체 카드를 재사용합니다. 향후 전혀 다른 관측기가 필요할 때 해당 모드의 분석 모듈을 추가하면 됩니다.

React 상태도 책임에 맞춰 둡니다. 2026-10-10부터 `AppLayout`의 `MonitoringProvider`가 상체와 키보드의 시작/일시정지·결과 상태를 소유합니다. 홈 카드와 오버레이는 같은 상태를 표시하며 화면 이동으로 세션을 폐기하지 않습니다. 각 분석기의 `key={run}`은 해당 모드의 새 실행만 초기화합니다. 카메라 Provider에 장치별 key를 두면 다른 모드까지 재설정될 수 있으므로 장치 선택은 내부 프로필을 갱신합니다. 상태 소유와 재설정 방식은 [React의 상태 공유](https://react.dev/learn/sharing-state-between-components), [상태 유지와 재설정](https://react.dev/learn/preserving-and-resetting-state) 계약을 따릅니다.

## 여러 사람이 AI로 작업할 때

1. 사람/작업별 브랜치와 별도 체크아웃 또는 worktree를 사용합니다. 같은 폴더에서 여러 AI가 동시에 파일을 덮어쓰는 방식은 피합니다.
2. 작업 시작 전에 소유할 파일, 변경할 동작, 실행할 테스트를 적습니다. 다른 모듈 변경이 필요하면 연결 담당자에게 계약 변경으로 전달합니다.
3. `monitorTypes.ts`, 공통 세션 훅, 공통 산식, 잠금 파일은 한 작업에서 통합합니다. 여러 작업이 동시에 바꾸지 않습니다.
4. 좌표 의미를 바꾸면 calibration 문서, 점수 지표·임계값·산식을 바꾸면 해당 `scorePolicyVersion`, 습관 규칙을 바꾸면 `habitPolicyVersion`을 함께 갱신합니다. 산식 변경 시 그 산식을 쓰는 모든 모드 버전을 올립니다.
5. 각 작업의 테스트가 통과한 뒤 통합 담당자가 `moti.cmd check`와 프론트 빌드를 실행합니다. 통합 과정에서 기존 키보드나 다른 모드 변경을 통째로 되돌리지 않습니다.

예시 AI 작업 지시:

```text
README와 docs/collaboration.md, docs/evaluation.md를 읽어.
담당 파일은 front/src/features/posture/modes/balance.ts와 관련 점수 테스트야.
좌우 균형 모드의 [변경 요구]를 구현해. 목 정책·카메라·공통 화면은 변경하지 마.
점수 정책 버전을 올리고 경계·누락·목 모드 비영향 테스트를 실행해.
다른 파일의 계약 변경이 필요하면 먼저 이유를 알려줘.
```

점수 수치의 의미와 현재 검증 범위는 [evaluation.md](evaluation.md)가 기준입니다. 파일을 나눴다는 사실이 측정 정확도나 의료적 타당성을 보장하지는 않습니다.

## 기록 담당 경계 (2026-09-19, 2026-10-03 서버 저장으로 변경)

목·좌우 균형 기록은 `front/src/features/statistics/UpperPanel.tsx`와 `front/src/features/history/RecordDetail.tsx`에서 표시합니다. `database/contracts.ts`(버전·직렬화), `recorder.ts`(시간 분할), `aggregation.ts`(순수 합산), `front/src/features/records/api.ts`(HTTP), `server/src/routes/records.ts`·`repositories/records.ts`(API·MySQL)는 공통 연결 담당자가 조정합니다. `database/` 계약을 바꾸면 서버도 같은 검증기를 쓰므로 서버를 다시 빌드·배포해야 합니다. 기록 기능이 점수/관측/카메라 정책을 소유하지 않습니다. 저장 경로와 복구·삭제 계약 변경은 [database/README.md](../database/README.md)와 해당 테스트를 함께 갱신합니다.

## 안구 모드 담당 경계

안구 계산·정책·영상 처리는 `front/src/features/eye/`가 소유합니다. 2026-11-23부터 `EyeMonitor`는 FaceLandmarker의 머리 행렬 출력을 켜고 얼굴 결과를 `onFace`로 상체 목 모델에 넘깁니다(깜빡임 계산과 랜드마크는 그대로). 2026-12-07부터 FaceLandmarker는 Worker(`faceWorker.ts`)에서 돌고, 분석을 보내기 직전 `onFacePending`으로 알려 상체 쪽이 같은 프레임의 얼굴을 기다리게 합니다(`posture/e19/frame.ts`). 옵션은 Worker와 화면 스레드 대체 경로가 함께 쓰는 `faceProtocol.ts`의 `FACE_OPTIONS`에 있습니다. 옵션을 바꿀 때는 E19 학습 조건(`config.json`의 runtime_requirements)과 맞는지 목 점수 담당과 함께 확인합니다. 2026-10-10부터 독립 `EyeSession` 화면은 제거하고 `EyeMonitor(shared)`가 상체의 기존 변환 영상과 스트림을 빌립니다. 카메라 시작/해제는 `PostureMonitor`가 소유하고 깜빡임은 `PostureMetrics`에서 빈도와 평균으로 표시합니다. 공통 기록·서버 계약은 연결 담당자가 조정합니다. 안구 정책 변경은 `eyePolicy.ts`, 안구 테스트, [eye-mode.md](eye-mode.md)를 함께 갱신합니다. 안구 결과는 공통 MySQL/HTTP 경계에 저장하고 기존 안구 통계·학습이력에서 조회합니다.

## 상체 통합 담당 경계 (2026-10-02)

사용자가 선택하는 상체 화면은 `upper_body` 하나이며 목·좌우 균형을 동시에 계산합니다. `modes/turtle.ts`(2026-11-23부터 E19 목 정책)와 `modes/balance.ts`(2026-11-25부터, 어깨 `shoulder.ts`를 대신함)는 독립 부위 정책이고 각자 조정값을 파일 맨 위에 둡니다. 한 카메라의 관측을 두 evaluation 상태와 두 저장 sink에 전달합니다. 조정값 해시가 정책 ID에 포함되며, 공식 변경 시 정책 버전도 올립니다. 습관 정책은 v3, 기준 스키마는 v2입니다. 저장 부위 키는 `turtle`/`balance`이고 이전 `shoulder` 기록은 쓰지 않습니다.

안구 저장 통합은 `database/eye.ts`, `eyeRecorder.ts`, `front/src/features/eye/recording.ts`와 공통 HTTP 저장소/API가 소유합니다. 안구 표본/순수 정책과 서버 인증/SQL을 분리하며 서버 추가 테이블은 `server/migrations/003_eye_records.sql`을 따릅니다. 안구 통계·학습이력은 기존 상체·키보드 화면과 함께 유지합니다.
