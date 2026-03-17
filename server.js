const express = require("express");
const fetch = require("node-fetch");

const app = express();
app.use(express.json());

const API_KEY = process.env.LOSTARK_API_KEY;
const API_BASE = "https://developer-lostark.game.onstove.com";

// --- 로스트아크 API 호출 헬퍼 ---

async function apiGet(path) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      Accept: "application/json",
      Authorization: `bearer ${API_KEY}`,
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API 오류: ${res.status}`);
  return res.json();
}

// 원정대 캐릭터 목록
async function getCharacters(name) {
  return apiGet(
    `/characters/${encodeURIComponent(name)}/siblings`
  );
}

// 캐릭터 프로필 (전투 스탯, 아이템 레벨 등)
async function getProfile(name) {
  return apiGet(
    `/armories/characters/${encodeURIComponent(name)}/profiles`
  );
}

// 장비
async function getEquipment(name) {
  return apiGet(
    `/armories/characters/${encodeURIComponent(name)}/equipment`
  );
}

// 각인
async function getEngravings(name) {
  return apiGet(
    `/armories/characters/${encodeURIComponent(name)}/engravings`
  );
}

// 보석
async function getGems(name) {
  return apiGet(
    `/armories/characters/${encodeURIComponent(name)}/gems`
  );
}

// --- 응답 텍스트 포맷팅 ---

function formatProfile(profile) {
  if (!profile) return "";
  const stats = (profile.Stats || [])
    .filter((s) =>
      ["치명", "특화", "신속", "제압", "인내", "숙련"].includes(s.Type)
    )
    .map((s) => `  ${s.Type}: ${s.Value}`)
    .join("\n");

  return [
    `[${profile.CharacterClassName}] ${profile.CharacterName}`,
    `서버: ${profile.ServerName}`,
    `전투 레벨: ${profile.CharacterLevel}`,
    `아이템 레벨: ${profile.ItemAvgLevel}`,
    `원정대 레벨: ${profile.ExpeditionLevel}`,
    `칭호: ${profile.Title || "없음"}`,
    `길드: ${profile.GuildName || "없음"}`,
    "",
    "◆ 전투 스탯",
    stats,
  ].join("\n");
}

function formatEngravings(data) {
  if (!data || !data.Effects || data.Effects.length === 0)
    return "\n◆ 각인\n  정보 없음";

  const list = data.Effects.map((e) => `  ${e.Name}`).join("\n");
  return `\n◆ 각인\n${list}`;
}

function formatGems(data) {
  if (!data || !data.Gems || data.Gems.length === 0)
    return "\n◆ 보석\n  정보 없음";

  const list = data.Gems.map(
    (g) => `  [${g.Level}레벨] ${g.Name}`
  ).join("\n");
  return `\n◆ 보석 (${data.Gems.length}개)\n${list}`;
}

function formatEquipment(items) {
  if (!items || items.length === 0) return "\n◆ 장비\n  정보 없음";

  const mainSlots = ["무기", "투구", "상의", "하의", "장갑", "어깨"];
  const main = items
    .filter((i) => mainSlots.includes(i.Type))
    .map((i) => {
      const grade = i.Grade || "";
      return `  [${i.Type}] ${grade} ${i.Name}`;
    })
    .join("\n");
  return `\n◆ 장비\n${main}`;
}

function formatSiblings(siblings) {
  if (!siblings || siblings.length === 0) return "";

  const sorted = [...siblings].sort(
    (a, b) => parseFloat(b.ItemAvgLevel.replace(",", "")) -
              parseFloat(a.ItemAvgLevel.replace(",", ""))
  );

  const list = sorted
    .slice(0, 10)
    .map(
      (c) =>
        `  Lv.${c.ItemAvgLevel} ${c.CharacterClassName} ${c.CharacterName}`
    )
    .join("\n");

  const header = `\n◆ 원정대 캐릭터 (상위 ${Math.min(10, sorted.length)}개 / 총 ${sorted.length}개)`;
  return `${header}\n${list}`;
}

// --- 메인 조회 함수 ---

async function lookupCharacter(name) {
  try {
    const [profile, engravings, gems, equipment, siblings] =
      await Promise.all([
        getProfile(name),
        getEngravings(name),
        getGems(name),
        getEquipment(name),
        getCharacters(name),
      ]);

    if (!profile) {
      return `"${name}" 캐릭터를 찾을 수 없습니다.\n이름을 다시 확인해 주세요.`;
    }

    return [
      "━━━━━━━━━━━━━━━━━━",
      formatProfile(profile),
      formatEngravings(engravings),
      formatGems(gems),
      formatEquipment(equipment),
      formatSiblings(siblings),
      "━━━━━━━━━━━━━━━━━━",
    ].join("\n");
  } catch (err) {
    console.error("조회 오류:", err);
    return "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.";
  }
}

// --- Express 라우트 ---

// 카카오봇 앱에서 호출하는 엔드포인트
app.get("/search", async (req, res) => {
  const name = req.query.name;
  if (!name) {
    return res.json({ result: "캐릭터 이름을 입력해 주세요.\n사용법: !캐릭터 이름" });
  }
  const result = await lookupCharacter(name);
  res.json({ result });
});

// 웹 페이지
app.get("/", (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>로스트아크 캐릭터 조회</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Malgun Gothic', sans-serif;
    background: #1a1a2e;
    color: #e0e0e0;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .header {
    background: linear-gradient(135deg, #16213e, #0f3460);
    width: 100%;
    padding: 30px 20px;
    text-align: center;
    box-shadow: 0 4px 15px rgba(0,0,0,0.3);
  }
  .header h1 {
    font-size: 24px;
    color: #e94560;
    margin-bottom: 8px;
  }
  .header p { font-size: 14px; color: #888; }
  .search-box {
    margin-top: 30px;
    display: flex;
    gap: 10px;
    width: 90%;
    max-width: 500px;
  }
  .search-box input {
    flex: 1;
    padding: 14px 18px;
    border: 2px solid #333;
    border-radius: 12px;
    background: #16213e;
    color: #fff;
    font-size: 16px;
    outline: none;
    transition: border-color 0.3s;
  }
  .search-box input:focus { border-color: #e94560; }
  .search-box button {
    padding: 14px 24px;
    background: #e94560;
    color: #fff;
    border: none;
    border-radius: 12px;
    font-size: 16px;
    font-weight: bold;
    cursor: pointer;
    transition: background 0.3s;
  }
  .search-box button:hover { background: #c73650; }
  .search-box button:disabled { background: #555; cursor: wait; }
  .result {
    margin-top: 20px;
    width: 90%;
    max-width: 500px;
    padding: 20px;
    background: #16213e;
    border-radius: 12px;
    white-space: pre-wrap;
    font-family: 'Courier New', monospace;
    font-size: 13px;
    line-height: 1.6;
    display: none;
    word-break: break-all;
    border: 1px solid #333;
  }
  .loading {
    margin-top: 20px;
    display: none;
    color: #e94560;
    font-size: 16px;
  }
  .loading::after {
    content: '';
    animation: dots 1.5s infinite;
  }
  @keyframes dots {
    0% { content: '.'; }
    33% { content: '..'; }
    66% { content: '...'; }
  }
</style>
</head>
<body>
  <div class="header">
    <h1>로스트아크 캐릭터 조회</h1>
    <p>캐릭터 이름을 입력하면 정보를 조회합니다</p>
  </div>
  <div class="search-box">
    <input type="text" id="nameInput" placeholder="캐릭터 이름 입력" autocomplete="off">
    <button id="searchBtn" onclick="search()">조회</button>
  </div>
  <div class="loading" id="loading">조회 중</div>
  <div class="result" id="result"></div>
  <script>
    var input = document.getElementById('nameInput');
    input.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') search();
    });
    function search() {
      var name = input.value.trim();
      if (!name) return;
      var btn = document.getElementById('searchBtn');
      var loading = document.getElementById('loading');
      var result = document.getElementById('result');
      btn.disabled = true;
      loading.style.display = 'block';
      result.style.display = 'none';
      fetch('/search?name=' + encodeURIComponent(name))
        .then(function(r) { return r.json(); })
        .then(function(data) {
          var text = data.result || '결과 없음';
          text = text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
          result.innerHTML = text;
          result.style.display = 'block';
        })
        .catch(function() {
          result.innerHTML = '서버 오류가 발생했습니다.';
          result.style.display = 'block';
        })
        .finally(function() {
          btn.disabled = false;
          loading.style.display = 'none';
        });
    }
  </script>
</body>
</html>`);
});

// --- 서버 시작 ---

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`서버가 포트 ${PORT}에서 실행 중입니다.`);
});

