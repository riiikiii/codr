package models

type Task struct {
	ID    string
	Title string
	Done  bool
}

func (t *Task) Complete() {
	t.Done = true
}
