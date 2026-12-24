package dto

import (
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/service"
)

// PipelineStatusResponse is the body of GET /api/v2/pipeline/live-status: the sst live-status shape plus horizon_td.
type PipelineStatusResponse struct {
	Data PipelineStatusData `json:"data"`
	Meta MetaResponse       `json:"meta"`
}

// PipelineStatusData is the live Single Story switch, the api_v1 pipeline release horizon and the live days.
type PipelineStatusData struct {
	ServingEnabled bool          `json:"serving_enabled"`
	HorizonTD      *string       `json:"horizon_td"`
	Days           []DayResponse `json:"days"`
}

// ToPipelineStatusResponse maps one pipeline live-status read.
func ToPipelineStatusResponse(status service.Status) PipelineStatusResponse {
	days := make([]DayResponse, 0, len(status.Days))
	for _, day := range status.Days {
		days = append(days, toDay(day))
	}

	return PipelineStatusResponse{
		Data: PipelineStatusData{ServingEnabled: status.ServingEnabled, HorizonTD: status.HorizonTD, Days: days},
		Meta: MetaResponse{Total: len(days), AsOfET: status.AsOf.Format(time.RFC3339), Zone: status.Zone},
	}
}
