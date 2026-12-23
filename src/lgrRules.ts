export interface LgrAbbreviation {
  abbr: string;
  en: string;
  ja: string;
}

export interface LgrValidationIssue {
  rule: string;
  message: string;
}

export const LGR_ABBREVIATIONS: readonly LgrAbbreviation[] = [
  { abbr: '1SG', en: '1st person singular', ja: '1人称単数' },
  { abbr: '2SG', en: '2nd person singular', ja: '2人称単数' },
  { abbr: '3SG', en: '3rd person singular', ja: '3人称単数' },
  { abbr: '1PL', en: '1st person plural', ja: '1人称複数' },
  { abbr: '2PL', en: '2nd person plural', ja: '2人称複数' },
  { abbr: '3PL', en: '3rd person plural', ja: '3人称複数' },
  { abbr: 'A', en: 'agent-like argument of transitive verb', ja: '他動詞の動作主項' },
  { abbr: 'ABL', en: 'ablative', ja: '奪格' },
  { abbr: 'ABS', en: 'absolutive', ja: '絶対格' },
  { abbr: 'ACC', en: 'accusative', ja: '対格' },
  { abbr: 'ADJ', en: 'adjective', ja: '形容詞' },
  { abbr: 'ADV', en: 'adverb(ial)', ja: '副詞' },
  { abbr: 'AGR', en: 'agreement', ja: '一致' },
  { abbr: 'ALL', en: 'allative', ja: '向格' },
  { abbr: 'ANTIP', en: 'antipassive', ja: '逆受動態' },
  { abbr: 'APPL', en: 'applicative', ja: '適用態' },
  { abbr: 'ART', en: 'article', ja: '冠詞' },
  { abbr: 'AUX', en: 'auxiliary', ja: '助動詞' },
  { abbr: 'BEN', en: 'benefactive', ja: '受益格' },
  { abbr: 'CAUS', en: 'causative', ja: '使役' },
  { abbr: 'CLF', en: 'classifier', ja: '類別詞' },
  { abbr: 'COM', en: 'comitative', ja: '共格' },
  { abbr: 'COMP', en: 'complementizer', ja: '補文標識' },
  { abbr: 'COMPL', en: 'completive', ja: '完了相' },
  { abbr: 'COND', en: 'conditional', ja: '条件法' },
  { abbr: 'COP', en: 'copula', ja: 'コピュラ' },
  { abbr: 'CVB', en: 'converb', ja: '副動詞' },
  { abbr: 'DAT', en: 'dative', ja: '与格' },
  { abbr: 'DECL', en: 'declarative', ja: '平叙文' },
  { abbr: 'DEF', en: 'definite', ja: '定' },
  { abbr: 'DEM', en: 'demonstrative', ja: '指示詞' },
  { abbr: 'DET', en: 'determiner', ja: '限定詞' },
  { abbr: 'DIST', en: 'distal', ja: '遠称' },
  { abbr: 'DISTR', en: 'distributive', ja: '配分' },
  { abbr: 'DU', en: 'dual', ja: '双数' },
  { abbr: 'DUR', en: 'durative', ja: '継続相' },
  { abbr: 'ERG', en: 'ergative', ja: '能格' },
  { abbr: 'EXCL', en: 'exclusive', ja: '除外' },
  { abbr: 'F', en: 'feminine', ja: '女性' },
  { abbr: 'FOC', en: 'focus', ja: '焦点' },
  { abbr: 'FUT', en: 'future', ja: '未来' },
  { abbr: 'GEN', en: 'genitive', ja: '属格' },
  { abbr: 'IMP', en: 'imperative', ja: '命令法' },
  { abbr: 'INCL', en: 'inclusive', ja: '包含' },
  { abbr: 'IND', en: 'indicative', ja: '直説法' },
  { abbr: 'INDF', en: 'indefinite', ja: '不定' },
  { abbr: 'INF', en: 'infinitive', ja: '不定詞' },
  { abbr: 'INS', en: 'instrumental', ja: '具格' },
  { abbr: 'INTR', en: 'intransitive', ja: '自動詞' },
  { abbr: 'IPFV', en: 'imperfective', ja: '不完結相' },
  { abbr: 'IRR', en: 'irrealis', ja: '非現実法' },
  { abbr: 'LOC', en: 'locative', ja: '処格' },
  { abbr: 'M', en: 'masculine', ja: '男性' },
  { abbr: 'N', en: 'neuter', ja: '中性' },
  { abbr: 'NEG', en: 'negation, negative', ja: '否定' },
  { abbr: 'NMLZ', en: 'nominalizer', ja: '名詞化' },
  { abbr: 'NOM', en: 'nominative', ja: '主格' },
  { abbr: 'OBJ', en: 'object', ja: '目的語' },
  { abbr: 'OBL', en: 'oblique', ja: '斜格' },
  { abbr: 'P', en: 'patient-like argument of transitive verb', ja: '他動詞の被動者項' },
  { abbr: 'PASS', en: 'passive', ja: '受動態' },
  { abbr: 'PFV', en: 'perfective', ja: '完結相' },
  { abbr: 'PL', en: 'plural', ja: '複数' },
  { abbr: 'POSS', en: 'possessive', ja: '所有' },
  { abbr: 'PRED', en: 'predicative', ja: '述語的' },
  { abbr: 'PRF', en: 'perfect', ja: '完了' },
  { abbr: 'PRS', en: 'present', ja: '現在' },
  { abbr: 'PROG', en: 'progressive', ja: '進行相' },
  { abbr: 'PROH', en: 'prohibitive', ja: '禁止' },
  { abbr: 'PROX', en: 'proximal', ja: '近称' },
  { abbr: 'PST', en: 'past', ja: '過去' },
  { abbr: 'PTCP', en: 'participle', ja: '分詞' },
  { abbr: 'PURP', en: 'purposive', ja: '目的' },
  { abbr: 'Q', en: 'question marker', ja: '疑問標識' },
  { abbr: 'QUOT', en: 'quotative', ja: '引用' },
  { abbr: 'RECP', en: 'reciprocal', ja: '相互' },
  { abbr: 'REFL', en: 'reflexive', ja: '再帰' },
  { abbr: 'REL', en: 'relative', ja: '関係標識' },
  { abbr: 'RES', en: 'resultative', ja: '結果相' },
  { abbr: 'S', en: 'single argument of intransitive verb', ja: '自動詞の単一項' },
  { abbr: 'SBJ', en: 'subject', ja: '主語' },
  { abbr: 'SBJV', en: 'subjunctive', ja: '接続法' },
  { abbr: 'SG', en: 'singular', ja: '単数' },
  { abbr: 'TOP', en: 'topic', ja: '主題' },
  { abbr: 'TR', en: 'transitive', ja: '他動詞' },
  { abbr: 'VOC', en: 'vocative', ja: '呼格' }
];

function countChar(str: string, ch: string): number {
  let count = 0;
  for (let i = 0; i < str.length; i++) {
    if (str[i] === ch) {
      count++;
    }
  }
  return count;
}

/**
 * Validates a surface/gloss token pair against Leipzig Glossing Rules (Rules 2, 5, 9).
 */
export function validateTokenLgr(surface: string, gloss: string): LgrValidationIssue[] {
  const issues: LgrValidationIssue[] = [];
  const s = surface.trim();
  const g = gloss.trim();

  if (!s || !g) {
    return issues;
  }

  const boundaryChecks: ReadonlyArray<[string, string]> = [
    ['-', '接辞境界 (-)'],
    ['=', '接語境界 (=)'],
    ['~', '重複 (~)']
  ];

  for (const [sym, label] of boundaryChecks) {
    const sc = countChar(s, sym);
    const gc = countChar(g, sym);
    if (sc !== gc) {
      issues.push({
        rule: 'Rule 2 / 10',
        message: `${label} の数が一致しません (原語: ${sc}, グロス: ${gc})`
      });
    }
  }

  const sInfix = (s.match(/<[^>]+>/g) ?? []).length;
  const gInfix = (g.match(/<[^>]+>/g) ?? []).length;
  if (sInfix !== gInfix) {
    issues.push({
      rule: 'Rule 9',
      message: `接中辞 (<...>) の数が一致しません (原語: ${sInfix}, グロス: ${gInfix})`
    });
  }

  if (/\b[123]\.(SG|PL|DU|NSG)\b/.test(g)) {
    issues.push({
      rule: 'Rule 5',
      message: '人称と数の間にはピリオドを入れません (例: 1.SG → 1SG)'
    });
  }

  return issues;
}
