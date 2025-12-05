export interface Root {
  data: Data;
  status: Status;
}

export interface Data {
  value: number; // example, 25
  value_classification: string;
  update_time: string;
}

export interface Status {
  timestamp: string;
  error_code: number;
  error_message: string;
  elapsed: number;
  credit_count: number;
  notice: string;
}
