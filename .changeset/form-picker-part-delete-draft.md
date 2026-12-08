---
'@vt-labs/form': patch
---

Under `ControlledField`, a date or time picker (`DateField`, `DateTimeField`, `TimePickerField`, and each end of `DateRangeField`) no longer reports a clear when the user deletes one part of a full date, such as the day. MUI hands over `null` there while the other parts stay on screen, and `onChange` now gets `{isDraft: true}` for it. Only a picker left with every part empty reports `{isDraft: false}`, including when the user deletes the parts one by one.
