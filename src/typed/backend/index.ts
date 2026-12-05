/**
 * The RV32 backend for typed.blocks: instruction selection by tiling value trees, linear-scan register
 * allocation, frames, encoding, `rv32.image` as a v6 representation, and runs on the reused emulator.
 * A port of Compiler Workbench's backend.js.
 */
export { BackendError, didYouMean, type BackendErrorCode } from './errors.js';
export { REGS, decode, divisionMagic, encodeOne, instruction, type Decoded, type MInsn } from './encode.js';
export {
  backendDefaults,
  backendExtras,
  backendOptionsAbout,
  checkBackendOptions,
  diffOptions,
  type BackendOptions,
  type BackendOptionsInput,
} from './options.js';
export { select, type SelectContext, type Selection } from './select.js';
export { allocate, intervals, machineBlocks, type Allocation, type Interval } from './regalloc.js';
export {
  compileImage,
  relaxBranches,
  variantChoices,
  finish,
  imageLowering,
  lowerImageChecked,
  lowerToImage,
  machineCode,
  type BackendFacts,
  type Finished,
  type Lowered,
  type MachineStages,
} from './compile.js';
export {
  ImageIR,
  codeBytes,
  fromBase64,
  imageAdapter,
  coverEntries,
  imageCorrespondence,
  imageEntities,
  imageRelations,
  insnId,
  toBase64,
  validateImage,
  type ImageFn,
  type ImageInsn,
  type Rv32Image,
} from './image.js';
export {
  diffImages,
  heat,
  imageAgrees,
  loweringContract,
  imageFromCode,
  imageStatus,
  runImage,
  type Heat,
  type ImageCheckParams,
  type ImageDiff,
  type ImageRun,
} from './run.js';
// IRWB-071-B: the backend as checked steps on a machine IR
export {
  MachIR,
  machAdapter,
  machEntities,
  machId,
  machItem,
  showInsn,
  validateMach,
  type MachFn,
  type MachStage,
  type Rv32Mach,
} from './mach.js';
export { runMach, type MachRun } from './mach-interp.js';
export {
  validateEquations,
  type EquationInput,
  type EquationProblem,
  type EquationResult,
} from './equations.js';
export {
  allocateMach,
  backendSteps,
  coalesceMach,
  encodeMach,
  selectMach,
  selectionContract,
  stepFunctions,
  symbolicSelection,
  wantsCoalescing,
  type BackendSteps,
  type SelectionCheck,
  type StepFunctions,
  type StepProblem,
} from './steps.js';
export {
  validateSelection,
  type BlockOutcome,
  type SelectionFacts,
  type SelectionValidation,
} from './select-check.js';
export { Normalizer, Terms, magicDivisor, evaluateRaw, valuation, type Sym } from './symbolic.js';
// IRWB-105: the four steps as one term on the chain, and the two lowerings as its two modes
export {
  backendTerm,
  lowerImageStepped,
  lowerImageValidated,
  StepRejected,
  TYPED_RUN,
  type BackendTermOptions,
  type StepTrace,
  type SteppedLowering,
} from './chain.js';
// IRWB-121 (5P-2): `correspondencePairs` and `traceBack` were re-exported here after IRWB-105 moved them into the
// framework; a domain module is not a second path to a framework name, so the callers import the barrel instead.
