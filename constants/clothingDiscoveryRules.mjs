const option = (value, en, zh, pattern) => ({ value, label: [en, zh], pattern });

export const CLOTHING_FACET_RULES = Object.freeze({
  season: [
    option('spring', 'Spring', '春季', /\bspring\b|春季|春裝/i),
    option('summer', 'Summer', '夏季', /\bsummer\b|夏季|夏裝/i),
    option('autumn', 'Autumn', '秋季', /\b(?:autumn|fall outfit)\b|秋季|秋裝/i),
    option('winter', 'Winter', '冬季', /\bwinter\b|冬季|冬裝/i),
  ],
  color: [
    option('white', 'White / ivory', '白／象牙白', /\b(?:white|ivory|cream)\b|白色|象牙白|奶油白/i),
    option('black', 'Black', '黑色', /\bblack\b|黑色/i),
    option('grey', 'Grey / silver', '灰／銀', /\b(?:gr[ae]y|silver)\b|灰色|銀色/i),
    option('beige', 'Beige / khaki', '米／卡其', /\b(?:beige|khaki|ecru)\b|米色|卡其/i),
    option('brown', 'Brown', '棕色', /\b(?:brown|camel|chocolate|tan)\b|棕色|咖啡色|駝色/i),
    option('blue', 'Blue / navy', '藍／海軍藍', /\b(?:blue|navy|indigo)\b|藍色|海軍藍|靛藍/i),
    option(
      'green',
      'Green / mint',
      '綠／薄荷綠',
      /\b(?:green|mint|olive|sage)\b|綠色|薄荷綠|橄欖綠/i,
    ),
    option('red', 'Red / burgundy', '紅／酒紅', /\b(?:red|burgundy|oxblood|maroon)\b|紅色|酒紅/i),
    option('pink', 'Pink', '粉紅', /\bpink\b|粉紅|粉色/i),
    option(
      'orange',
      'Orange / terracotta',
      '橘／陶土',
      /\b(?:orange|terracotta|rust)\b|橘色|橙色|陶土色/i,
    ),
    option(
      'yellow',
      'Yellow / gold',
      '黃／金',
      /\b(?:yellow|gold|golden|mustard)\b|黃色|金色|芥末黃/i,
    ),
    option(
      'purple',
      'Purple / lavender',
      '紫／薰衣草',
      /\b(?:purple|lavender|lilac)\b|紫色|薰衣草/i,
    ),
  ],
  style: [
    option('knit', 'Knit', '針織', /\b(?:knit|knitted|knitwear)\b|針織/i),
    option('denim', 'Denim', '牛仔', /\b(?:denim|jeans)\b|牛仔/i),
    option('lace', 'Lace', '蕾絲', /\blace\b|蕾絲/i),
    option('floral', 'Floral', '碎花', /\bfloral\b|碎花|花卉印花/i),
    option('pleated', 'Pleated', '百褶', /\bpleat(?:ed|s)?\b|百褶|壓褶/i),
    option('leather', 'Leather', '皮革', /\bleather\b|皮革/i),
    option('satin', 'Satin', '緞面', /\bsatin\b|緞面/i),
    option(
      'frill',
      'Frills / ruffles',
      '荷葉／皺褶',
      /\b(?:frill|frilled|ruffle|ruffled|ruffles)\b|荷葉邊|荷葉|皺褶/i,
    ),
  ],
  occasion: [
    option('everyday', 'Everyday', '日常', /\b(?:casual|everyday|daily wear)\b|日常|休閒/i),
    option('office', 'Office', '通勤', /\b(?:office|workwear|business wear)\b|通勤|辦公|上班/i),
    option('formal', 'Formal', '正式', /\b(?:formal|black tie)\b|正式場合|正式服裝/i),
    option('party', 'Party', '聚會', /\b(?:party|evening wear|cocktail)\b|聚會|晚宴|派對/i),
    option('sport', 'Sport', '運動', /\b(?:sport|sports|athletic|workout|activewear)\b|運動/i),
  ],
});

export const CLOTHING_FACET_OPTIONS = Object.freeze(
  Object.fromEntries(
    Object.entries(CLOTHING_FACET_RULES).map(([facet, rules]) => [
      facet,
      [
        ...rules.map(({ value, label }) => ({ value, label })),
        {
          value: 'unspecified',
          label: ['Unspecified', '未標示'],
        },
      ],
    ]),
  ),
);

export function deriveClothingFacets(material) {
  const record = { season: [], color: [], style: [], occasion: [], evidence: {} };
  for (const [facet, rules] of Object.entries(CLOTHING_FACET_RULES)) {
    for (const { value, pattern } of rules) {
      for (const field of ['description', 'title', 'descriptionZh', 'titleZh', 'prompt']) {
        const text = material[field];
        const match = typeof text === 'string' ? text.match(pattern) : null;
        if (!match) continue;
        record[facet].push(value);
        (record.evidence[facet] ??= {})[value] = {
          ruleId: `text-${facet}-${value}`,
          field,
          text: match[0],
        };
        break;
      }
    }
  }
  return record;
}
