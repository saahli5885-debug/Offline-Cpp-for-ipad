export interface DebugScalarWatch {
  kind: 'scalar';
  name: string;
  type: string;
  value: string;
  scope: 'local' | 'global';
}

export interface DebugArray1DWatch {
  kind: 'array1d';
  name: string;
  type: string;
  length: number;
  elements: string[];
  truncated: boolean;
  scope: 'local' | 'global';
}

export interface DebugMatrix2DWatch {
  kind: 'matrix2d';
  name: string;
  type: string;
  rows: number;
  cols: number;
  cells: string[][];
  truncatedRows: boolean;
  truncatedCols: boolean;
  scope: 'local' | 'global';
}

export type DebugWatchItem = DebugScalarWatch | DebugArray1DWatch | DebugMatrix2DWatch;

export interface DebugCallFrame {
  functionName: string;
  line: number;
}

export interface DebugPauseSnapshot {
  line: number;
  functionName: string;
  callStack: DebugCallFrame[];
  locals: DebugWatchItem[];
  globals: DebugWatchItem[];
  stepCount: number;
}

export type DebugResumeAction = 'continue' | 'step';
