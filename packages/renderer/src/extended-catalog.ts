import type { CatalogEntry } from "./catalog";

export const EXTENDED_CATALOG: CatalogEntry[] = [
  {
    "kind": "stacked_area",
    "component": "StackedAreaChart",
    "use": "composition of several measures over time",
    "rows": "many",
    "encodings": {
      "x": {
        "type": "dimension"
      },
      "y": {
        "type": "measure",
        "many": true
      }
    }
  },
  {
    "kind": "radar",
    "component": "RadarChart",
    "use": "multiple capabilities on a common scale",
    "rows": "many",
    "encodings": {
      "index": {
        "type": "dimension"
      },
      "values": {
        "type": "measure",
        "many": true
      }
    }
  },
  {
    "kind": "scatter",
    "component": "ScatterChart",
    "use": "relationship between two numeric measures",
    "rows": "many",
    "encodings": {
      "x": {
        "type": "measure"
      },
      "y": {
        "type": "measure"
      },
      "name": {
        "type": "dimension",
        "optional": true
      },
      "group": {
        "type": "dimension",
        "optional": true
      },
      "size": {
        "type": "measure",
        "optional": true
      }
    }
  },
  {
    "kind": "bubble",
    "component": "BubbleChart",
    "use": "two measures with a third encoded by point size",
    "rows": "many",
    "encodings": {
      "x": {
        "type": "measure"
      },
      "y": {
        "type": "measure"
      },
      "size": {
        "type": "measure"
      },
      "name": {
        "type": "dimension",
        "optional": true
      },
      "group": {
        "type": "dimension",
        "optional": true
      }
    }
  },
  {
    "kind": "radial_bar",
    "component": "RadialBarChart",
    "use": "several rates against a shared maximum",
    "rows": "many",
    "encodings": {
      "name": {
        "type": "dimension"
      },
      "value": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "timeline",
    "component": "TimelineChart",
    "use": "dated milestones and events",
    "rows": "many",
    "encodings": {
      "date": {
        "type": "dimension"
      },
      "label": {
        "type": "dimension"
      },
      "category": {
        "type": "dimension",
        "optional": true
      },
      "description": {
        "type": "dimension",
        "optional": true
      }
    }
  },
  {
    "kind": "bullet",
    "component": "BulletChart",
    "use": "actuals against targets and optional reference ranges",
    "rows": "many",
    "encodings": {
      "name": {
        "type": "dimension"
      },
      "actual": {
        "type": "measure"
      },
      "target": {
        "type": "measure"
      },
      "comparative": {
        "type": "measure",
        "optional": true
      }
    }
  },
  {
    "kind": "polar_area",
    "component": "PolarAreaChart",
    "use": "category values shown as radial sectors",
    "rows": "many",
    "encodings": {
      "name": {
        "type": "dimension"
      },
      "value": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "composition_band",
    "component": "CompositionBandChart",
    "use": "compact proportional composition with a key",
    "rows": "many",
    "encodings": {
      "name": {
        "type": "dimension"
      },
      "value": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "paired_bar",
    "component": "PairedBarChart",
    "use": "two measures side by side per category",
    "rows": "many",
    "encodings": {
      "name": {
        "type": "dimension"
      },
      "a": {
        "type": "measure"
      },
      "b": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "status_strip",
    "component": "StatusStripChart",
    "use": "status and optional item count per workstream",
    "rows": "many",
    "encodings": {
      "label": {
        "type": "dimension"
      },
      "status": {
        "type": "dimension"
      },
      "count": {
        "type": "measure",
        "optional": true
      }
    }
  },
  {
    "kind": "competitive_positioning",
    "component": "CompetitivePositioningChart",
    "use": "named entities positioned on two numeric dimensions",
    "rows": "many",
    "encodings": {
      "name": {
        "type": "dimension"
      },
      "x": {
        "type": "measure"
      },
      "y": {
        "type": "measure"
      },
      "size": {
        "type": "measure",
        "optional": true
      }
    }
  },
  {
    "kind": "swot",
    "component": "SWOTAnalysisCard",
    "use": "strategic factors categorized as strengths, weaknesses, opportunities or threats",
    "rows": "many",
    "encodings": {
      "category": {
        "type": "dimension"
      },
      "text": {
        "type": "dimension"
      }
    }
  },
  {
    "kind": "pestle",
    "component": "PestleAnalysisCard",
    "use": "factors categorized as political, economic, sociocultural, technological, legal or environmental",
    "rows": "many",
    "encodings": {
      "category": {
        "type": "dimension"
      },
      "text": {
        "type": "dimension"
      }
    }
  },
  {
    "kind": "risk_matrix",
    "component": "RiskMatrixChart",
    "use": "likelihood and impact on ordinal integer scales 1–5",
    "rows": "many",
    "encodings": {
      "name": {
        "type": "dimension"
      },
      "likelihood": {
        "type": "measure"
      },
      "impact": {
        "type": "measure"
      },
      "id": {
        "type": "dimension",
        "optional": true
      }
    }
  },
  {
    "kind": "histogram",
    "component": "HistogramChart",
    "use": "distribution of raw numeric observations",
    "rows": "many",
    "encodings": {
      "value": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "box_plot",
    "component": "BoxPlotChart",
    "use": "quartiles and outliers of numeric observations per group",
    "rows": "many",
    "encodings": {
      "group": {
        "type": "dimension"
      },
      "value": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "control",
    "component": "ControlChart",
    "use": "numeric process observations against supplied established mean/lcl/ucl",
    "rows": "many",
    "encodings": {
      "time": {
        "type": "dimension"
      },
      "value": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "violin",
    "component": "ViolinChart",
    "use": "density of raw numeric observations per group",
    "rows": "many",
    "encodings": {
      "group": {
        "type": "dimension"
      },
      "value": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "candlestick",
    "component": "CandlestickChart",
    "use": "open/high/low/close observations per date",
    "rows": "many",
    "encodings": {
      "date": {
        "type": "dimension"
      },
      "open": {
        "type": "measure"
      },
      "high": {
        "type": "measure"
      },
      "low": {
        "type": "measure"
      },
      "close": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "volcano",
    "component": "VolcanoPlot",
    "use": "signed log2 effects versus nonnegative -log10 adjusted-p significance",
    "rows": "many",
    "encodings": {
      "effect": {
        "type": "measure"
      },
      "significance": {
        "type": "measure"
      },
      "id": {
        "type": "dimension",
        "optional": true
      },
      "name": {
        "type": "dimension",
        "optional": true
      }
    }
  },
  {
    "kind": "choropleth",
    "component": "ChoroplethMap",
    "use": "country/region values on a world map",
    "rows": "many",
    "encodings": {
      "region": {
        "type": "dimension"
      },
      "value": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "bubble_map",
    "component": "BubbleMap",
    "use": "sized points at explicit longitude/latitude coordinates",
    "rows": "many",
    "encodings": {
      "name": {
        "type": "dimension"
      },
      "longitude": {
        "type": "measure"
      },
      "latitude": {
        "type": "measure"
      },
      "value": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "connection_map",
    "component": "ConnectionMap",
    "use": "weighted routes between named geographic endpoints",
    "rows": "many",
    "encodings": {
      "source": {
        "type": "dimension"
      },
      "sourceLongitude": {
        "type": "measure"
      },
      "sourceLatitude": {
        "type": "measure"
      },
      "target": {
        "type": "dimension"
      },
      "targetLongitude": {
        "type": "measure"
      },
      "targetLatitude": {
        "type": "measure"
      },
      "value": {
        "type": "measure",
        "optional": true
      }
    }
  },
  {
    "kind": "tile_map",
    "component": "TileMap",
    "use": "interactive geographic points over host-configured map tiles",
    "rows": "many",
    "encodings": {
      "name": {
        "type": "dimension"
      },
      "longitude": {
        "type": "measure"
      },
      "latitude": {
        "type": "measure"
      },
      "value": {
        "type": "measure",
        "optional": true
      },
      "details": {
        "type": "dimension",
        "optional": true
      }
    }
  },
  {
    "kind": "network",
    "component": "NetworkGraph",
    "use": "weighted directed links between named nodes",
    "rows": "many",
    "encodings": {
      "source": {
        "type": "dimension"
      },
      "target": {
        "type": "dimension"
      },
      "value": {
        "type": "measure",
        "optional": true
      },
      "sourceGroup": {
        "type": "measure",
        "optional": true
      },
      "targetGroup": {
        "type": "measure",
        "optional": true
      }
    }
  },
  {
    "kind": "dependency_tree",
    "component": "DependencyTree",
    "use": "hierarchy with unique ids and nullable parent ids",
    "rows": "many",
    "encodings": {
      "id": {
        "type": "dimension"
      },
      "parent": {
        "type": "dimension"
      },
      "name": {
        "type": "dimension"
      }
    }
  },
  {
    "kind": "chord",
    "component": "ChordDiagram",
    "use": "directed interaction matrix from weighted source/target rows",
    "rows": "many",
    "encodings": {
      "source": {
        "type": "dimension"
      },
      "target": {
        "type": "dimension"
      },
      "value": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "metric_strip",
    "component": "MetricStrip",
    "use": "a labeled strip of scalar indicators",
    "rows": "many",
    "encodings": {
      "label": {
        "type": "dimension"
      },
      "value": {
        "type": "any"
      },
      "sub": {
        "type": "dimension",
        "optional": true
      },
      "delta": {
        "type": "measure",
        "optional": true
      }
    }
  },
  {
    "kind": "flow",
    "component": "FlowChart",
    "use": "positioned workflow nodes and optional outgoing edges; supports all six node types",
    "rows": "many",
    "encodings": {
      "id": {
        "type": "dimension"
      },
      "label": {
        "type": "dimension"
      },
      "type": {
        "type": "dimension"
      },
      "x": {
        "type": "measure"
      },
      "y": {
        "type": "measure"
      },
      "target": {
        "type": "dimension",
        "optional": true
      },
      "edgeLabel": {
        "type": "dimension",
        "optional": true
      },
      "parent": {
        "type": "dimension",
        "optional": true
      },
      "width": {
        "type": "measure",
        "optional": true
      },
      "height": {
        "type": "measure",
        "optional": true
      },
      "subtitle": {
        "type": "dimension",
        "optional": true
      }
    }
  },
  {
    "kind": "severity",
    "component": "SeverityCard",
    "use": "status and a human-readable message",
    "rows": "one",
    "encodings": {
      "status": {
        "type": "dimension"
      },
      "message": {
        "type": "dimension"
      }
    }
  },
  {
    "kind": "matrix",
    "component": "MatrixTable",
    "use": "long-form cross-tabulation; duplicate cells sum by row/column dimensions",
    "rows": "many",
    "encodings": {
      "rows": {
        "type": "dimension",
        "many": true
      },
      "columns": {
        "type": "dimension",
        "many": true
      },
      "values": {
        "type": "measure",
        "many": true
      }
    }
  },
  {
    "kind": "forecast",
    "component": "ForecastBand",
    "use": "actuals, forecasts and supplied lower/upper planning bounds",
    "rows": "many",
    "encodings": {
      "time": {
        "type": "dimension"
      },
      "actual": {
        "type": "measure"
      },
      "forecast": {
        "type": "measure"
      },
      "lowerBound": {
        "type": "measure"
      },
      "upperBound": {
        "type": "measure"
      }
    }
  },
  {
    "kind": "anomaly",
    "component": "AnomalyTimeline",
    "use": "numeric observations with explicit boolean anomaly flags",
    "rows": "many",
    "encodings": {
      "time": {
        "type": "dimension"
      },
      "value": {
        "type": "measure"
      },
      "isAnomaly": {
        "type": "any"
      }
    }
  },
  {
    "kind": "insight",
    "component": "InsightCard",
    "use": "a source-grounded insight with severity and summary",
    "rows": "one",
    "encodings": {
      "severity": {
        "type": "dimension"
      },
      "summary": {
        "type": "dimension"
      },
      "metric": {
        "type": "measure",
        "optional": true
      },
      "evidenceIds": {
        "type": "dimension",
        "optional": true
      }
    }
  },
  {
    "kind": "recommendation",
    "component": "RecommendationCard",
    "use": "an action, confidence, impact and reason",
    "rows": "one",
    "encodings": {
      "action": {
        "type": "dimension"
      },
      "confidence": {
        "type": "measure"
      },
      "impact": {
        "type": "dimension"
      },
      "reason": {
        "type": "dimension"
      }
    }
  }
];
