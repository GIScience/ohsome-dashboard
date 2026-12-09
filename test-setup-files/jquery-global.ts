import jq from 'jquery';

// Semantic UI and its plugins expect jQuery as a global when they are evaluated.
(globalThis as any).$ = jq;
(globalThis as any).jQuery = jq;
