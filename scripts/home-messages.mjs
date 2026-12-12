// Delay route-specific copy. Shared dialogs, menu labels and template error
// messages must still work before the first navigation.
export function homeMessages(messages) {
  const deferred =
    /^(main|panel|travel|service|tryon|idphoto|portrait|style_collage|couple_group|multi_person|enhance|prompt_gallery|restore|themed|batch)\./;
  const shared = new Set([
    'main.unsaved_confirm',
    'main.compare_slider_label',
    'main.compare_before',
    'main.compare_after',
    'batch.title',
    'prompt_gallery.title',
    'style_collage.error_max',
    'style_collage.error_need_count',
  ]);
  return Object.fromEntries(
    Object.entries(messages).filter(([key]) => !deferred.test(key) || shared.has(key)),
  );
}
