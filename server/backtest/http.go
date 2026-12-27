package backtest

import (
	"encoding/json"
	"net/http"
)

func WriteErr(w http.ResponseWriter, err error) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(Status(err))
	be, ok := err.(Error)
	if !ok {
		be = Error{Code: "invalid_request", Message: err.Error()}
	}
	_ = json.NewEncoder(w).Encode(be)
}

func WriteJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}

func HandleSessionGet(sess *Session) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		WriteJSON(w, sess.Snapshot())
	}
}

func HandleRunGet(sess *Session) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		reply, err := sess.Run(r.PathValue("runId"))
		if err != nil {
			WriteErr(w, err)
			return
		}
		WriteJSON(w, reply)
	}
}

func HandleInspectGet(sess *Session) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		reply, err := InspectRun(sess, r.PathValue("runId"), r.PathValue("tradeId"))
		if err != nil {
			WriteErr(w, err)
			return
		}
		WriteJSON(w, reply)
	}
}

func HandleRunDelete(sess *Session) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		reply, err := sess.Delete(r.PathValue("runId"))
		if err != nil {
			WriteErr(w, err)
			return
		}
		WriteJSON(w, reply)
	}
}

func HandlePinPost(sess *Session) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		reply, err := sess.Pin(r.PathValue("runId"))
		if err != nil {
			WriteErr(w, err)
			return
		}
		WriteJSON(w, reply)
	}
}

func HandlePinDelete(sess *Session) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		reply, err := sess.Unpin(r.PathValue("runId"))
		if err != nil {
			WriteErr(w, err)
			return
		}
		WriteJSON(w, reply)
	}
}
