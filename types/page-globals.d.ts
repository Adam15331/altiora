// Top-level consts of classic data scripts that app.html loads before the modules that read them
// (statement-review.js). Absent in Node, where those modules check with typeof first.
declare const qualificationMappings: any;
declare const fieldProfiles: any;
// What the browser tests call inside the page (tests/e2e/longitudinal.e2e.mjs). The pure modules never
// read these: lint fails there on any name that isn't declared for the file.
declare const AltioraState: any;
declare const AltioraDiscover: any;
declare const AltioraGuide: any;
declare const AltioraOutcomes: any;
declare const AltioraSharedContext: any;
declare const AltioraSchemas: any;
declare function shareContext(include: string[]): any;
declare function switchMode(mode: string): void;
