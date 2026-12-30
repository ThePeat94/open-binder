-- +goose Up

UPDATE binders SET settings = settings || '{"gaps": true}';

-- By color, mana value and name was only what every binder began with.
UPDATE binders SET settings = settings || '{"order": [{"by": "set", "desc": false}, {"by": "number", "desc": false}]}'
WHERE settings -> 'order' =
  '[{"by": "color", "desc": false}, {"by": "cmc", "desc": false}, {"by": "name", "desc": false}]';
