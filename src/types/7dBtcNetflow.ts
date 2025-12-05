export interface Root {
  metric: Metric;
  chart: Chart;
  dataKeys: string[];
  result: Result;
}

export interface Metric {
  asset: Asset;
  category: Category;
  fields: Field[];
  metricOption: MetricOption;
  id: string;
  title: Title;
  description: Description;
  path: string;
  apiDocsUrl: string;
  proChart: boolean;
  alert: boolean;
  csv: boolean;
  minimumPlanType: any;
  createdAt: string;
}

export interface Asset {
  id: string;
  path: string;
  name: Name;
  symbol: string;
  price: boolean;
}

export interface Name {
  en: string;
  ko: string;
}

export interface Category {
  id: string;
  path: string;
  name: Name2;
}

export interface Name2 {
  en: string;
  ko: string;
}

export interface Field {
  id: string;
  key: string;
  name: Name3;
}

export interface Name3 {
  en: string;
  ko: string;
}

export interface MetricOption {
  metricChartType: string;
  chartStyle: string;
  priceScale: string;
  metricScale: string;
  expectedCloseWindows: string[];
  combineYaxis: boolean;
  metricType: string;
}

export interface Title {
  en: string;
  ko: string;
}

export interface Description {
  en: string;
  ko: string;
}

export interface Chart {
  exchange: Exchange;
  id: string;
  title: Title2;
  alertMetricFieldIds: string[];
}

export interface Exchange {
  name: Name4;
  key: string;
}

export interface Name4 {
  en: string;
  ko: string;
}

export interface Title2 {
  en: string;
  ko: string;
}

export interface Result {
  data: number[][]; //example, [1764288000000, -4040.57177178]
  paging: Paging;
}

export interface Paging {
  nextCursor: string;
}
