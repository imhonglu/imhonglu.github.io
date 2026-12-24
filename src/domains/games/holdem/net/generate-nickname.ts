const adjectives = [
  ["훌륭한", "Great"],
  ["침착한", "Calm"],
  ["용감한", "Brave"],
  ["재빠른", "Swift"],
  ["영리한", "Clever"],
  ["대담한", "Bold"],
  ["차분한", "Composed"],
  ["행운의", "Lucky"],
  ["당당한", "Confident"],
  ["날카로운", "Sharp"],
  ["유쾌한", "Cheerful"],
  ["신중한", "Careful"],
  ["기민한", "Quick"],
  ["화려한", "Dazzling"],
  ["단단한", "Solid"],
  ["명랑한", "Lively"],
] satisfies readonly (readonly [string, string])[];

const animals = [
  ["사자", "Lion"],
  ["여우", "Fox"],
  ["호랑이", "Tiger"],
  ["독수리", "Eagle"],
  ["늑대", "Wolf"],
  ["매", "Hawk"],
  ["수달", "Otter"],
  ["판다", "Panda"],
  ["고래", "Whale"],
  ["올빼미", "Owl"],
  ["표범", "Leopard"],
  ["까마귀", "Crow"],
  ["돌고래", "Dolphin"],
  ["곰", "Bear"],
  ["사슴", "Deer"],
  ["치타", "Cheetah"],
] satisfies readonly (readonly [string, string])[];

/** 같은 뜻의 단어와 동일한 세 자리 숫자로 구성한 한국어와 영어 닉네임입니다. */
export interface GeneratedNickname {
  readonly ko: string;
  readonly en: string;
}

/** 난수를 0부터 항목 수 미만의 정수로 제한하고 NaN은 0으로 처리합니다. */
function randomIndex(value: number, count: number) {
  return Number.isNaN(value) ? 0 : Math.min(count - 1, Math.max(0, Math.floor(value * count)));
}

/** 한국어와 영어 닉네임을 한 쌍으로 만듭니다.
 *
 * @remarks
 * 형용사, 동물, 세 자리 숫자(100~999) 순으로 `rng`를 한 번씩 총 3회 호출합니다.
 *
 * @param rng - 0 이상 1 미만의 난수를 반환하는 함수입니다. 생략하면 Math.random을 사용합니다.
 */
export function generateNickname(rng: () => number = Math.random): GeneratedNickname {
  const [koAdjective, enAdjective] = adjectives[randomIndex(rng(), adjectives.length)];
  const [koAnimal, enAnimal] = animals[randomIndex(rng(), animals.length)];
  const suffix = 100 + randomIndex(rng(), 900);

  return {
    ko: `${koAdjective}${koAnimal}${suffix}`,
    en: `${enAdjective}${enAnimal}${suffix}`,
  };
}
