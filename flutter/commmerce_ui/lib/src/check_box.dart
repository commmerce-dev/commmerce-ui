import 'package:flutter/material.dart';

import 'generated/tokens.g.dart';
import 'theme.dart';

/// The outline of an empty box, as on `<cm-checkbox>`: border-strong, text-secondary when disabled. Material leaves
/// it out on a ticked or mixed box, where [cmCheckFill] draws the box.
BorderSide cmCheckSide(CmColors c, {bool enabled = true}) => BorderSide(color: enabled ? c.borderStrong : c.textSecondary);

/// The box fill for every state, as on `<cm-checkbox>`, so a box is always visible: checked and mixed boxes are
/// filled (owner decision, Dec 2026) in the primary action colour, with its text colour for the mark; disabled: a
/// ticked fill in text-secondary, as on CmRadio, and an empty box on bg-input-filled; otherwise bg-surface.
WidgetStateProperty<Color> cmCheckFill(CmColors c) => WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected)
    ? (s.contains(WidgetState.disabled) ? c.textSecondary : c.actionPrimary)
    : s.contains(WidgetState.disabled)
        ? c.bgInputFilled
        : c.bgSurface);

/// The bare 16px selection box (18 on touch screens) used by list and table rows. Not exported: rows use it next
/// to their own content; forms use [CmCheckbox], which has a label.
class CmRowCheck extends StatelessWidget {
  const CmRowCheck({super.key, required this.value, required this.onChanged, required this.semanticLabel, this.tristate = false});

  /// Null shows the mixed state (with [tristate]).
  final bool? value;
  final ValueChanged<bool?>? onChanged;
  final String semanticLabel;
  final bool tristate;

  @override
  Widget build(BuildContext context) {
    final c = CmTheme.colorsOf(context);
    final box = cmIsTouch(context) ? 18.0 : 16.0;
    return SizedBox.square(
      dimension: box,
      // Material draws an 18px box.
      child: Transform.scale(
        scale: box / 18,
        child: Checkbox(
          value: value,
          tristate: tristate,
          onChanged: onChanged,
          materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
          visualDensity: VisualDensity.compact,
          side: cmCheckSide(c, enabled: onChanged != null),
          fillColor: cmCheckFill(c),
          checkColor: c.actionPrimaryText,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(CmRadius.xs)),
          semanticLabel: semanticLabel,
        ),
      ),
    );
  }
}
