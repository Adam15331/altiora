// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — context-schema.js
 *
 * The two open file formats, as JSON Schema (draft 2020-12), and a small
 * validator for them:
 *   CONTEXT   "altiora-context":  a read-only copy of what a student chose to
 *             share (shared-context.js builds it)
 *   PROPOSAL  "altiora-proposal": changes someone suggests to the student's
 *             own plan (proposals.js reads it)
 * They name no assistant, company or product: anything that reads and writes
 * JSON can use them. Documented in docs/context-schema.md.
 *
 * This file is the source. `node scripts/build-schemas.mjs` writes
 * schemas/*.json and the field tables in the docs from it.
 *
 * Extra keywords, for people and tools to read (they validate nothing):
 *   x-sensitive  true on personal information about the student
 *   x-section    the choice on the share page that includes this part
 *
 * Versions: "1.0" is <major>.<minor>. Adding an optional field raises the
 * minor number; anything else raises the major one. A published schema file
 * never changes: a new version is a new file.
 *   1.1 adds "journey" (phase, objectives, milestones, next check-in) and
 *       "progress" (what was finished and what came of it, applications, open
 *       questions). "priorities" are now the same suggestions Home shows.
 *
 * validate() supports only the keywords used here, and throws on any other,
 * so a schema can never be half-checked. It never runs text as code (the Content
 * Security Policy forbids it). tests/context-schema.test.mjs compares it
 * with Ajv.
 *
 * Browser: classic script, exposes `AltioraSchemas`. Node: module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  const VERSION = '1.1';            // the shared context
  const PROPOSAL_VERSION = '1.0';   // suggestions: unchanged
  const BASE = 'https://usealtiora.com/schemas/';
  const CONTEXT_URL = `${BASE}altiora-context-${VERSION}.json`;
  const PROPOSAL_URL = `${BASE}altiora-proposal-${PROPOSAL_VERSION}.json`;
  const DRAFT = 'https://json-schema.org/draft/2020-12/schema';

  // Kept in step with state.js by tests/context-schema.test.mjs.
  const SYSTEMS = ['UK_A_Level', 'IB', 'US_AP', 'SG_A_Level', 'HK_DSE'];
  const TESTS = ['SAT', 'ACT', 'UCAT', 'LNAT', 'TMUA', 'ESAT', 'TARA', 'STEP', 'IELTS', 'TOEFL'];
  const TEST_STATUSES = ['considering', 'planned', 'registered', 'taken'];
  const TAGS = ['dream', 'reach', 'likely'];
  // Every grade on every curriculum's scale, plus an IB total from 24 to 45.
  // Whether it fits the student's own curriculum is checked in proposals.js.
  const GRADE = '^(A\\*|[A-EUS]|5\\*\\*|5\\*|[1-7]|2[4-9]|3[0-9]|4[0-5])$';

  /** @param {string} description @param {any} [more] */
  const str = (description, more = {}) => ({ type: 'string', description, ...more });
  /** @param {string} description */
  const day = description => str(description, { format: 'date' });
  /** @param {string} description @param {any} items @param {any} [more] */
  const list = (description, items, more = {}) => ({ type: 'array', description, items, ...more });
  /** @param {string} description @param {string[]} required @param {any} properties @param {any} [more] */
  const obj = (description, required, properties, more = {}) => ({ type: 'object', description, additionalProperties: false, required, properties, ...more });
  const PERSONAL = { 'x-sensitive': true };
  /** @param {string} id */
  const section = id => ({ 'x-section': id });

  const requirementIds = list('Ids of the requirement records this refers to.', { type: 'string' });
  const targetIds = list('Course ids this is for.', { type: 'string' });
  /** @param {string} description */
  const gradeMap = description => ({ type: 'object', description, additionalProperties: { type: 'string', pattern: GRADE } });

  const SURE = { enum: ['official', 'student', 'typical'] };
  const milestone = (/** @type {string} */ text) => obj(text, ['title', 'from', 'to', 'when', 'certainty'], {
    title: str('What it is.'), from: day('First day of the period, or the day itself.'), to: day('Last day.'), when: str('The same, in words.'),
    certainty: str('"official": read on an official page. "student": the student added it. "typical": usual months for planning, never a deadline.', SURE),
  });

  const CONTEXT = {
    $schema: DRAFT,
    $id: CONTEXT_URL,
    title: 'Altiora shared context',
    ...obj('A read-only copy of what a student chose to share from Altiora. A part the student did not choose is absent.', ['format', 'version', 'createdAt', 'included', 'about', 'proposals'], {
      $schema: str('The address of this schema.', { const: CONTEXT_URL }),
      format: str('Always "altiora-context".', { const: 'altiora-context' }),
      version: str('The version of this format.', { const: VERSION }),
      createdAt: str('When the student made this copy (UTC).', { format: 'date-time' }),
      included: list('The parts the student chose.', { type: 'string', enum: ['basics', 'grades', 'tests', 'notes', 'targets', 'requirements', 'gaps', 'journey', 'progress', 'priorities', 'plan', 'deadlines'] }, { minItems: 1 }),
      about: str('How to read this file, in words.'),
      proposals: obj('How to suggest changes back.', ['format', 'version', 'schema'], {
        format: str('The format to answer in.', { const: 'altiora-proposal' }),
        version: str('Its version.', { const: PROPOSAL_VERSION }),
        schema: str('The address of its schema.', { const: PROPOSAL_URL }),
      }),
      profile: obj('The student’s own details. Only the chosen parts are present.', [], {
        curriculum: str('The curriculum.', { enum: SYSTEMS, ...PERSONAL, ...section('basics') }),
        yearGroup: str('The year group, in the student’s own system.', { ...PERSONAL, ...section('basics') }),
        yearsUntilApplication: { type: 'integer', minimum: 0, maximum: 3, description: 'Years until the student applies. 0 is the application year; 3 is three or more.', ...PERSONAL, ...section('basics') },
        subjects: list('The subjects taken.', { type: 'string' }, { ...PERSONAL, ...section('basics') }),
        predictedGrades: { ...gradeMap('Predicted grade for each subject (not IB).'), ...PERSONAL, ...section('grades') },
        predictedTotal: str('Predicted IB total (IB only).', { pattern: GRADE, ...PERSONAL, ...section('grades') }),
        currentGrades: { ...gradeMap('Current grade for each subject.'), ...PERSONAL, ...section('grades') },
        testPlans: list('Tests the student is planning for.', obj('One test.', ['id', 'test', 'status'], {
          id: str('Use this id to suggest a change to it.'),
          test: str('The test.', { enum: TESTS }),
          status: str('How far the student has got.', { enum: TEST_STATUSES }),
          targetDate: day('The student’s own target date.'),
        }), { ...PERSONAL, ...section('tests') }),
        notes: str('The student’s own notes, word for word.', { ...PERSONAL, ...section('notes') }),
      }),
      targets: list('Saved courses, in the student’s own order.', obj('One course.', ['courseId', 'institution', 'course'], {
        courseId: str('Altiora’s permanent id for the course.'),
        institution: str('The university.'),
        course: str('The course name.'),
        country: str('The country.'),
        label: str('The student’s own label. Not an estimate of anything.', { enum: TAGS }),
      }), { ...PERSONAL, ...section('targets') }),
      requirements: list('Verified requirements for those courses. Anything Altiora has not fully verified is left out.', obj('One requirement.', ['id', 'courseId', 'label', 'requirementType', 'value', 'verificationStatus', 'lastChecked', 'sources'], {
        id: str('Permanent id: <entry year>:<course id>:<category>.'),
        courseId: str('The course it belongs to.'),
        label: str('What it covers.'),
        requirementType: str('The type of requirement.'),
        value: str('The requirement, as the record holds it.'),
        conditions: str('Notes and exceptions.'),
        verificationStatus: str('Always "verified".', { const: 'verified' }),
        lastChecked: day('When Altiora last read the source.'),
        sources: list('Where it was read.', obj('One source.', ['url', 'label', 'type'], {
          url: str('The page.', { pattern: '^https?://' }),
          label: str('Its name.'),
          type: str('Who published it.', { enum: ['official', 'secondary'] }),
        }), { minItems: 1 }),
      }), section('requirements')),
      gapAnalysis: list('The student’s profile against each course’s verified requirements.', obj('One course.', ['courseId', 'checks', 'notCompared', 'unverified'], {
        courseId: str('The course.'),
        checks: list('One entry for each requirement compared.', obj('One comparison.', ['requirementId', 'label', 'status', 'required', 'yours'], {
          requirementId: str('The requirement compared.'),
          label: str('What was compared.'),
          status: str('A fact about the two values, never a chance of an offer.', { enum: ['met', 'not-met', 'at-risk', 'insufficient-data'] }),
          required: str('What the course asks for.'),
          yours: str('What the student entered.', PERSONAL),
        })),
        notCompared: list('Verified requirements stated in words. Read the source.', obj('One requirement.', ['requirementId', 'label', 'text'], {
          requirementId: str('The requirement.'), label: str('What it covers.'), text: str('What it says.'),
        })),
        unverified: list('Requirements Altiora has not fully verified. No value is given.', obj('One requirement.', ['requirementId', 'label', 'verificationStatus'], {
          requirementId: str('The requirement.'), label: str('What it covers.'), verificationStatus: str('Its status.', { enum: ['needs-review', 'unverified', 'not-applicable'] }),
        })),
        assessment: obj('How Altiora reads this course for the student, in the words every page uses. Facts about subjects and grades, never a chance of an offer.', ['label'], {
          label: str('In a few words. No figure that is only partly checked is given.', PERSONAL),
          requirementsForEntryYear: { type: 'integer', description: 'The entry year the requirements are for.' }, studentEntryYear: { type: 'integer', description: 'The entry year the student plans.' },
        }),
      }), { ...PERSONAL, ...section('gaps') }),
      priorities: obj('Altiora’s suggestions for what to do first, the same ones Home shows. Recommendations, not requirements.', ['status', 'items'], {
        status: str('"quiet" means nothing needs doing now.', { enum: ['ranked', 'quiet'] }),
        summary: str('Where the student stands, as Home says it.'),
        quietReason: str('When nothing needs doing: on-track, waiting for something external, waiting for information from the student, set aside by the student, or none (Altiora has no advice, which is a gap in Altiora).', { enum: ['on-track', 'external', 'information', 'set-aside', 'none'] }),
        why: str('When nothing needs doing: the reason in words.'),
        items: list('At most three, most important first.', obj('One priority.', ['key', 'type', 'title', 'rationale', 'requirementIds', 'targetIds', 'nextActions'], {
          key: str('Its key.'), type: str('Its type.'), title: str('What to focus on.'), rationale: str('Why.'),
          objective: str('The longer aim it serves.'), nextMilestone: milestone('The next milestone for that aim.'),
          requirementIds, targetIds, nextActions: list('Suggested next steps.', { type: 'string' }),
        }), { maxItems: 3 }),
      }, { ...PERSONAL, ...section('priorities') }),
      journey: obj('Where the student is on the way to university, and what is ahead.', ['phase', 'objectives', 'milestones', 'nextCheckIn'], {
        phase: str('The main job now.'),
        term: str('The part of the school year.'),
        entryYear: { type: 'integer', minimum: 2000, maximum: 2100, description: 'The year the student plans to start.' },
        objectives: list('What the student is working towards now.', obj('One aim.', ['area', 'objective'], { area: str('The piece of work.'), objective: str('Its aim.') })),
        milestones: list('Still ahead, in date order.', milestone('One milestone.')),
        nextCheckIn: day('When Altiora suggests looking again.'),
      }, { ...PERSONAL, ...section('journey') }),
      progress: obj('What has happened, as the student recorded it. Nothing is assumed from time passing.', ['finished', 'applications', 'unresolved'], {
        finished: list('Recently finished steps, newest first.', obj('One step.', ['text', 'finishedOn'], { text: str('The step.'), finishedOn: day('When.'), outcome: str('What came of it.') })),
        applications: list('Applications with something recorded.', obj('One application.', ['courseId', 'status'], {
          courseId: str('The course.'), status: str('Whether it was sent.', { enum: ['submitted', 'not-applying'] }), on: day('When.'),
          decision: str('The university’s answer.', { enum: ['offer', 'conditional', 'rejected', 'waitlist'] }), reply: str('The student’s reply.', { enum: ['accepted', 'declined'] }),
        })),
        unresolved: list('What isn’t known yet: questions Altiora is asking, and steps left waiting or unclear.', obj('One of them.', ['text'], { text: str('What it is.'), state: str('The last answer.'), askAgainOn: day('When it comes back.') })),
      }, { ...PERSONAL, ...section('progress') }),
      plan: list('The student’s plan steps.', obj('One step.', ['id', 'text', 'dueDate', 'done'], {
        id: str('Use this id to suggest a change to it.'),
        text: str('The step.'),
        for: str('The priority or suggestion it came from.'),
        dueDate: day('When it is due.'),
        done: { type: 'boolean', description: 'Ticked by the student.' },
        requirementIds, targetIds,
      }), { ...PERSONAL, ...section('plan') }),
      deadlines: list('The student’s own deadlines, and official dates for the shared courses.', obj('One date.', ['id', 'title', 'date', 'sourceType', 'verificationStatus', 'done'], {
        id: str('For one of the student’s own dates, use this id to suggest a change to it.'),
        title: str('What it is.'),
        date: day('The day, or the first day of a range.'),
        endDate: day('The last day of a range.'),
        time: str('The published time, if there is one.'),
        sourceType: str('"official" was read on an official page; "student" was added by the student and never checked.', { enum: ['official', 'student'] }),
        verificationStatus: str('Official dates are verified; the student’s own are not.', { enum: ['verified', 'unverified'] }),
        sourceUrl: str('The official page.', { pattern: '^https?://' }),
        lastChecked: day('When Altiora last read that page.'),
        targetIds,
        done: { type: 'boolean', description: 'Ticked by the student.' },
      }), { ...PERSONAL, ...section('deadlines') }),
    }),
  };

  /* ─── Proposals ─── */
  const TEXT_MAX = 400;    // state.js PLAN_TEXT_MAX
  const TITLE_MAX = 120;   // state.js DEADLINE_TITLE_MAX
  const base = {
    id: str('Your own id for this change, unique in the file.', { pattern: '^[A-Za-z0-9_-]{1,40}$' }),
    reason: str('Why, in words. Shown to the student.', { maxLength: 300 }),
  };
  const itemId = str('The id of the item to change, from the shared context.', { minLength: 1, maxLength: 80 });
  /** @param {string} field @param {string} action @param {string} description @param {string[]} required @param {any} props */
  const change = (field, action, description, required, props) => obj(description, ['id', 'field', 'action', ...required], {
    id: base.id, field: { const: field }, action: { const: action }, ...props, reason: base.reason,
  });
  const from = str('The value you saw. The student is told if it has changed since.', { maxLength: 10 });
  const grade = str('The new grade, on the student’s own scale.', { pattern: GRADE });
  const subject = str('The subject, spelled as in the shared context.', { minLength: 1, maxLength: 80 });
  const testValue = { test: str('The test.', { enum: TESTS }), status: str('How far the student has got.', { enum: TEST_STATUSES }), targetDate: day('The target date.') };
  const deadlineValue = { title: str('What it is.', { minLength: 1, maxLength: TITLE_MAX }), date: day('The day.') };
  const stepValue = { text: str('The step.', { minLength: 1, maxLength: TEXT_MAX }), dueDate: day('When it is due.') };
  const done = { type: 'boolean', description: 'Whether it is finished.' };

  const PROPOSAL = {
    $schema: DRAFT,
    $id: PROPOSAL_URL,
    title: 'Altiora proposal',
    ...obj('Changes suggested to a student’s own profile and plan. Nothing is applied until the student accepts it, change by change. Requirements, official dates and courses can’t be changed.', ['format', 'version', 'createdAt', 'source', 'changes'], {
      $schema: str('The address of this schema.', { const: PROPOSAL_URL }),
      format: str('Always "altiora-proposal".', { const: 'altiora-proposal' }),
      version: str('The version of this format.', { const: PROPOSAL_VERSION }),
      createdAt: str('When the proposal was made.', { format: 'date-time' }),
      source: obj('Who or what is suggesting this. Shown to the student.', ['name'], {
        name: str('A name the student will recognise.', { minLength: 1, maxLength: 80 }),
        note: str('A short message.', { maxLength: 500 }),
      }),
      changes: list('The suggested changes. Each can be accepted or rejected on its own.', {
        oneOf: [
          change('profile.predictedGrades', 'set', 'Set a predicted grade. Give the subject, or leave it out for an IB total.', ['to'], { subject, from, to: grade }),
          change('profile.currentGrades', 'set', 'Set a current grade.', ['subject', 'to'], { subject, from, to: grade }),
          change('profile.testPlans', 'add', 'Add a test.', ['value'], { value: obj('The test plan.', ['test', 'status'], testValue) }),
          change('profile.testPlans', 'update', 'Change a test’s status or date.', ['itemId', 'value'], { itemId, value: obj('What changes.', [], { status: testValue.status, targetDate: testValue.targetDate }, { minProperties: 1 }) }),
          change('profile.testPlans', 'remove', 'Remove a test.', ['itemId'], { itemId }),
          change('deadlines', 'add', 'Add one of the student’s own deadlines.', ['value'], { value: obj('The deadline.', ['title', 'date'], { ...deadlineValue, courseId: str('A saved course it is for.', { minLength: 1, maxLength: 80 }) }) }),
          change('deadlines', 'update', 'Change one of the student’s own deadlines.', ['itemId', 'value'], { itemId, value: obj('What changes.', [], { ...deadlineValue, done }, { minProperties: 1 }) }),
          change('deadlines', 'remove', 'Remove one of the student’s own deadlines.', ['itemId'], { itemId }),
          change('plan', 'add', 'Add a plan step.', ['value'], { value: obj('The step.', ['text', 'dueDate'], stepValue) }),
          change('plan', 'update', 'Change a plan step.', ['itemId', 'value'], { itemId, value: obj('What changes.', [], { ...stepValue, done }, { minProperties: 1 }) }),
          change('plan', 'remove', 'Remove a plan step.', ['itemId'], { itemId }),
        ],
      }, { minItems: 1, maxItems: 50 }),
    }),
  };

  /* ─── The validator ─── */
  /** @typedef {{path: Array<string | number>, code: string, message: string}} SchemaError */
  const NOTES = new Set(['$schema', '$id', 'title', 'description', 'x-sensitive', 'x-section']);
  const own = (/** @type {any} */ o, /** @type {string} */ k) => Object.prototype.hasOwnProperty.call(o, k);
  const isObject = (/** @type {any} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  /** @param {any} v */
  const typeOf = v => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
  const TYPE_NAME = /** @type {Record<string, string>} */ ({ string: 'text', object: 'an object', array: 'a list', integer: 'a whole number', boolean: 'true or false' });

  /** A real calendar date. @param {string} v */
  function isDate(v) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }
  /** @param {string} v */
  const isDateTime = v => {
    const m = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/.exec(v);
    return !!m && isDate(m[1]);
  };

  /**
   * @param {any} schema @param {any} value @param {Array<string | number>} [path]
   * @returns {SchemaError[]}  empty when the value fits
   */
  function validate(schema, value, path = []) {
    /** @type {SchemaError[]} */ const errors = [];
    const fail = (/** @type {string} */ code, /** @type {string} */ message, /** @type {Array<string | number>} */ at = path) => { errors.push({ path: at, code, message }); };
    if (own(schema, 'type') && typeOf(value) !== schema.type) {
      fail('type', `should be ${TYPE_NAME[schema.type] ?? schema.type}`);
      return errors;
    }
    for (const [key, rule] of Object.entries(schema)) {
      if (NOTES.has(key)) continue;
      switch (key) {
        case 'type': break;
        case 'const': if (value !== rule) fail('const', `should be “${rule}”`); break;
        case 'enum': if (!rule.includes(value)) fail('enum', `should be one of: ${rule.join(', ')}`); break;
        case 'minLength': if (typeof value === 'string' && [...value].length < rule) fail('minLength', 'is empty'); break;
        case 'maxLength': if (typeof value === 'string' && [...value].length > rule) fail('maxLength', `is longer than ${rule} characters`); break;
        case 'pattern': if (typeof value === 'string' && !new RegExp(rule, 'u').test(value)) fail('pattern', rule === GRADE ? 'isn’t a grade Altiora knows' : 'isn’t in the right form'); break;
        case 'format':
          if (typeof value === 'string' && !(rule === 'date' ? isDate(value) : isDateTime(value))) fail('format', rule === 'date' ? 'should be a real date, written YYYY-MM-DD' : 'should be a date and time, such as 2026-12-22T09:00:00Z');
          break;
        case 'minimum': if (typeof value === 'number' && value < rule) fail('minimum', `should be at least ${rule}`); break;
        case 'maximum': if (typeof value === 'number' && value > rule) fail('maximum', `should be at most ${rule}`); break;
        case 'minItems': if (Array.isArray(value) && value.length < rule) fail('minItems', 'is empty'); break;
        case 'maxItems': if (Array.isArray(value) && value.length > rule) fail('maxItems', `has more than ${rule} entries`); break;
        case 'items': if (Array.isArray(value)) value.forEach((v, i) => errors.push(...validate(rule, v, [...path, i]))); break;
        case 'minProperties': if (isObject(value) && Object.keys(value).length < rule) fail('minProperties', 'is empty'); break;
        case 'required': if (isObject(value)) for (const k of rule) if (!own(value, k)) fail('required', 'is missing', [...path, k]); break;
        case 'properties': if (isObject(value)) for (const k of Object.keys(rule)) if (own(value, k)) errors.push(...validate(rule[k], value[k], [...path, k])); break;
        case 'additionalProperties':
          if (isObject(value)) for (const k of Object.keys(value)) {
            if (own(schema.properties ?? {}, k)) continue;
            if (rule === false) fail('unknown', 'isn’t part of this format', [...path, k]);
            else errors.push(...validate(rule, value[k], [...path, k]));
          }
          break;
        case 'oneOf': {
          const results = rule.map((/** @type {any} */ s) => validate(s, value, path));
          if (results.filter((/** @type {any[]} */ r) => !r.length).length === 1) break;
          // Explain the branch the value is trying to be: same field and action.
          const same = (/** @type {any} */ s, /** @type {string} */ k) => isObject(value) && own(value, k) && s.properties?.[k]?.const === value[k];
          const at = rule.findIndex((/** @type {any} */ s) => same(s, 'field') && same(s, 'action'));
          if (at !== -1) errors.push(...results[at]);
          else if (!isObject(value)) fail('type', 'should be an object');
          else {
            const byField = rule.filter((/** @type {any} */ s) => same(s, 'field'));
            const k = byField.length ? 'action' : 'field';
            const allowed = [...new Set((byField.length ? byField : rule).map((/** @type {any} */ s) => s.properties[k].const))];
            fail(k === 'field' ? 'field' : 'action', `should be one of: ${allowed.join(', ')}`, [...path, k]);
          }
          break;
        }
        default: throw new Error(`context-schema.js: unsupported keyword "${key}"`);
      }
    }
    return errors;
  }

  const api = { VERSION, PROPOSAL_VERSION, CONTEXT, PROPOSAL, CONTEXT_URL, PROPOSAL_URL, SYSTEMS, TESTS, TEST_STATUSES, TAGS, GRADE, TEXT_MAX, TITLE_MAX, validate, isDate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraSchemas = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
