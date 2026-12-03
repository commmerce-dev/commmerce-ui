import 'package:flutter/material.dart';

import 'generated/tokens.g.dart';
import 'theme.dart';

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
          side: BorderSide(color: onChanged != null ? c.borderStrong : c.textSecondary),
          // Checked and mixed boxes are filled (owner decision, Dec 2026), like the web: the primary action colour with
          // its text colour for the mark; disabled: the outline and a ticked fill in text-secondary, as on CmRadio.
          fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected)
              ? (s.contains(WidgetState.disabled) ? c.textSecondary : c.actionPrimary)
              : s.contains(WidgetState.disabled) ? c.bgInputFilled : c.bgSurface),
          checkColor: c.actionPrimaryText,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(CmRadius.xs)),
          semanticLabel: semanticLabel,
        ),
      ),
    );
  }
}
