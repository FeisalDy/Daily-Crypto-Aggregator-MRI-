export interface Root {
  code: number;
  success: boolean;
  message: string;
  data: Data;
}

export interface Data {
  weekList: WeekList[];
  special: Special[];
  line: Line;
}

export interface WeekList {
  id: any;
  value1: number;
  value2: any;
  value3: any;
  value4: any;
  value5: any;
  value6: any;
  value7: any;
  value8: any;
  value9: any;
  value10: any;
  value11: any;
  value12: any;
  value13: any;
  type: string;
  createTime: string;
  btcPrice: number;
}

export interface Special {
  id: number;
  codeType: string;
  value1: string;
  value2: string;
  type: string;
  createTime: string;
}

export interface Line {
  value6: any[];
  timeList: number[];
  value5: any[];
  value8: any[];
  value7: any[];
  value2: any[];
  value1: number[];
  value4: any[];
  value3: any[];
  btcPrice: number[];
  value9: any[];
  value11: any[];
  value10: any[];
  value13: any[];
  value12: any[];
}
