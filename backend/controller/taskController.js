
const Task = require("../models/Task");
const Employee = require("../models/Employee");

// Get all tasks
const getTasks = async (req, res) => {
    try {
        const tasks = await Task.find().populate("assignedTo", "name employeeId");
        res.status(200).json(tasks);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Get task by ID
const getTaskById = async (req, res) => {
    try {
        const task = await Task.findById(req.params.id)
            .populate("assignedTo", "name employeeId");

        if (!task) {
            return res.status(404).json({ message: "Task not found" });
        }

        res.status(200).json(task);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Create task
const createTask = async (req, res) => {
    try {
        const {
            title,
            description,
            priority,
            status,
            tags,
            dueDate,
            assignedTo
        } = req.body;

        if (assignedTo) {
            const employee = await Employee.findById(assignedTo);

            if (!employee) {
                return res.status(404).json({
                    message: "Assigned employee not found"
                });
            }
        }

        const task = await Task.create({
            title,
            description,
            priority,
            status,
            tags,
            dueDate,
            assignedTo: assignedTo || null
        });

        const savedTask = await Task.findById(task._id)
            .populate("assignedTo", "name employeeId");

        res.status(201).json({
            message: "Task created successfully",
            task: savedTask
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Update task
const updateTask = async (req, res) => {
    try {
        const task = await Task.findById(req.params.id);

        if (!task) {
            return res.status(404).json({ message: "Task not found" });
        }

        const {
            title,
            description,
            priority,
            status,
            tags,
            dueDate,
            assignedTo
        } = req.body;

        if (assignedTo) {
            const employee = await Employee.findById(assignedTo);

            if (!employee) {
                return res.status(404).json({
                    message: "Assigned employee not found"
                });
            }
            task.assignedTo = assignedTo;
        }

        task.title = title ?? task.title;
        task.description = description ?? task.description;
        task.priority = priority ?? task.priority;
        task.status = status ?? task.status;
        task.tags = tags ?? task.tags;
        task.dueDate = dueDate ?? task.dueDate;

        await task.save();

        const updatedTask = await Task.findById(task._id)
            .populate("assignedTo", "name employeeId");

        res.status(200).json({
            message: "Task updated successfully",
            task: updatedTask
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Delete task
const deleteTask = async (req, res) => {
    try {
        const task = await Task.findByIdAndDelete(req.params.id);

        if (!task) {
            return res.status(404).json({ message: "Task not found" });
        }

        res.status(200).json({
            message: "Task deleted successfully"
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Export functions
module.exports = {
    getTasks,
    getTaskById,
    createTask,
    updateTask,
    deleteTask
};
