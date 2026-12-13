package worker

import "sample/go/models"

type Runner struct {
	Name string
}

func (r *Runner) Execute(task *models.Task) bool {
	task.Complete()
	return task.Done
}
