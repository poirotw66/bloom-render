export const tools = {
  crop: ['Smart crop', '智慧裁切'],
  resize: ['Social resize', '社群尺寸'],
  color: ['Colour & filters', '調色與濾鏡'],
  watermark: ['Watermark', '浮水印'],
  brand: ['Brand kit', '品牌視覺'],
  background: ['Replace background', '更換背景'],
  extend: ['Expand canvas', 'AI 擴圖'],
  poster: ['Advertising poster', '廣告海報'],
  eraseText: ['Remove text', '文字移除'],
  cutout: ['Local cutout', '本機去背'],
  remove: ['Remove object', '移除物件'],
  product: ['Product studio', '商品攝影'],
  model: ['E-commerce model', '電商模特兒'],
  hair: ['Hairstyle', '髮型模擬'],
  makeup: ['Makeup', '妝容模擬'],
};
export type Tool = keyof typeof tools;
