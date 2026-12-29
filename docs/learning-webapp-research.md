# 교실 웹앱 사례 조사와 골든벨 개선점

조사일: 2026-12-29

## 조사 범위와 한계
| 대상 | 본 것 | 못 본 것 |
|---|---|---|
| 무무클래스 (www.mumuclass.kr) | 공개 첫 화면의 글과 앱 목록(710개 표시) | 자동화 브라우저가 보안 검사에 막혀 화면과 앱은 써 보지 못함 |
| 불곰코끼리샘의 앱 제작실 (learn.mumuworld.com) | 심화 과정, 포트폴리오, 제작기 3편의 글 | 제작기 3편은 전체가 아니라 주요 부분만 읽음 |
| 다람노트 (daramnote.com) | 첫 화면, 앱 소개 2개, 운영 가이드 3개 | 앱 본체는 다른 주소라 실행하지 못함 |
| 바이브홍 (www.vivehong.shop) | 첫 화면, 모음, 앱 소개 2개 | 앱 본체는 다른 주소라 실행하지 못함 |

앱의 조작감, 소리, 모션은 비교하지 못했다. 아래 내용은 공개된 소개와 제작 기록에 근거한다.

## 배울 점
1. **교실의 순간으로 고르게 한다.** 다람노트의 첫 질문은 "오늘 교실에서 무엇을 하시나요?"이고 아침 활동·수업 시간·학급 운영 등으로 나눈다. 바이브홍은 대상·학년·활동 방식으로 거른다.
2. **들어가는 시간을 없앤다.** 다람노트는 가입 없이 짧은 주소와 QR로 연다. 한 차시 40분에서 접속 시간을 줄이는 것을 기준으로 삼는다.
3. **앱마다 수업에서 쓰는 순서를 적는다.** 바이브홍의 교실 재판소는 사건 읽기 → 판정 → 분포 확인 → 논거 읽기 → 재판정 → 성찰로 안내한다. 생각을 한 번 더 바꿔 볼 기회가 흐름 안에 있다.
4. **예상하고, 조작하고, 설명하게 한다.** 무무수학 계열 소개는 대부분 "조건 살피기 → 직접 조작 → 결과를 설명하기" 구조다.
5. **배움과 재미를 따로 확인한다.** 무무히스토리 제작기는 만화를 전투 보상으로 잠그지 않았고, "재미있었다"를 배움의 증거로 보지 않는다.
6. **실명을 받지 않는다.** 다람노트는 번호·별명·PIN으로 운영하고 그 원칙을 가이드로 공개한다.
7. **실패를 기록한다.** 지식의 왕국 제작기는 증상·원인·수정·확인 범위를 남긴다. 직접 연결이 일부 학교망에서 막힌 일, 저장에 실패했는데 메모리에는 저장된 것처럼 남은 일이 대표적이다.
8. **검증을 부풀리지 않는다.** 가상 학생 30명 시험과 실제 교실 30대 시험을 구분해 적는다.

## 골든벨에 비춰 보기
개발용 서버에서 첫 화면, 1번 문항, 정답 공개, 휴대폰 연결까지 직접 진행했다.

**이미 좋은 점:** 문제가 크게 읽힌다. 누를 버튼이 금색 하나로 분명하다. 휴대폰 연결에 교사 승인을 거친다. 문제 내용은 서버로 보내지 않는다. 연결이 끊겨도 PC로 진행할 수 있다.

| 우선순위 | 고칠 점 | 근거 |
|---|---|---|
| 1 | **기본 19문항에 해설 넣기** | 정답 화면에 해설을 띄우는 기능은 있지만 `sample.json`의 해설이 19개 모두 비어 있다. OX 문항은 정답이 O나 X로만 끝난다 |
| 2 | **새로고침해도 이어서 진행하기** | 출제한 문제 표시(`used`)가 메모리에만 있다(`pilot.js:2`). 행사 중 새로고침하면 사라지고 휴대폰 연결도 끊긴다 |
| 3 | **진행 버튼 키우기** | 1280×720에서 하단 버튼 높이가 32~40px이다. 전자칠판에서 손으로 누르기에 작다. 권장 기준은 44px 이상 |
| 4 | **하루 사용량 안내하기** | 연결 중에는 두 기기가 최대 초당 2.6회 정도 요청한다. 계산상 1시간에 약 9,400건, 무료 한도로 하루 10시간 남짓이다. 한 계정에서 여러 행사를 동시에 하면 부족할 수 있다 |

2번은 코드로 확인했고 새로고침 시험은 하지 않았다. 4번은 계산값이며 실제 사용량을 재지 않았다.
이번 조사에서는 앱 코드를 고치지 않았다.

## 출처
- https://www.mumuclass.kr/
- https://learn.mumuworld.com/courses/advanced/ , https://learn.mumuworld.com/portfolio/
- https://learn.mumuworld.com/materials/stories/kingdom/lecture.html
- https://learn.mumuworld.com/materials/stories/mumusport/training.html
- https://learn.mumuworld.com/materials/stories/mumu-history/lecture.html
- https://daramnote.com/ , https://daramnote.com/guides/educational-games-guide , https://daramnote.com/guides/student-privacy-and-safe-web
- https://www.vivehong.shop/ , https://www.vivehong.shop/collections
- https://developers.cloudflare.com/workers/platform/limits/ , https://developers.cloudflare.com/durable-objects/platform/pricing/ , https://developers.cloudflare.com/workers-ai/platform/pricing/
