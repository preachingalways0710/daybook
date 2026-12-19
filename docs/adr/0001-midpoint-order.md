# 1. Lists are ordered by a midpoint number on each record

Date: 2026-12-19 · Status: accepted

Every record has a numeric `order`. To move something we set its order to the midpoint of its new neighbours (or ±1000 at an end). Only the moved record changes, so a move is one small sync with no conflicts across devices. The maths lives only in `js/order.js`; call `between`, `beside`, `first` or `last` instead of writing it inline.

Rejected: renumbering the whole list on each move (touches every record, so two devices moving things at once would fight).
