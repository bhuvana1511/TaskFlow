
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

require('dotenv').config();

const db = require('./database');

const app = express();
const PORT = process.env.PORT || 5000;

// ==============================
// BASIC CONFIGURATION
// ==============================

app.use(cors());
app.use(express.json());

const uploadDir = path.join(__dirname, 'uploads');

if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// ==============================
// FILE UPLOAD CONFIGURATION
// ==============================

const allowedTypes = {
    '.pdf': ['application/pdf'],
    '.doc': ['application/msword'],
    '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    '.xls': ['application/vnd.ms-excel'],
    '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    '.ppt': ['application/vnd.ms-powerpoint'],
    '.pptx': ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    '.csv': ['text/csv', 'application/vnd.ms-excel', 'application/octet-stream'],
    '.txt': ['text/plain'],
    '.png': ['image/png'],
    '.jpg': ['image/jpeg'],
    '.jpeg': ['image/jpeg'],
    '.gif': ['image/gif'],
    '.webp': ['image/webp']
};

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },

    filename: (req, file, cb) => {
        const extension = path.extname(file.originalname).toLowerCase();
        const uniqueName =
            `${Date.now()}-${require('crypto').randomUUID()}${extension}`;

        cb(null, uniqueName);
    }
});

const upload = multer({
    storage,

    limits: {
        fileSize: 10 * 1024 * 1024,
        files: 1
    },

    fileFilter: (req, file, cb) => {
        const extension = path.extname(file.originalname).toLowerCase();
        const validMimes = allowedTypes[extension];

        if (!validMimes || !validMimes.includes(file.mimetype)) {
            return cb(new Error(
                'Unsupported file type. Please upload a supported document or image.'
            ));
        }

        cb(null, true);
    }
});

// ==============================
// FILE CLEANUP HELPER
// ==============================

function removeStoredFile(filename) {
    if (!filename) return;

    const safeName = path.basename(filename);
    const filePath = path.join(uploadDir, safeName);

    fs.unlink(filePath, (err) => {
        if (err && err.code !== 'ENOENT') {
            console.error('File cleanup failed:', err.message);
        }
    });
}

// ==============================
// HOME ROUTE
// ==============================

app.get('/', (req, res) => {
    res.send('TaskFlow Backend is running!');
});

// ==============================
// ACTIVITY HISTORY HELPER
// ==============================

function recordActivity(taskId, taskTitle, action, details, callback) {
    const sql = `
        INSERT INTO activity_logs
        (task_id, task_title, action, details)
        VALUES (?, ?, ?, ?)
    `;

    db.query(sql, [taskId, taskTitle, action, details], (err, result) => {
        if (err) {
            console.error('Activity logging failed:', err.message);
        }

        if (callback) callback(err, result);
    });
}

// ==============================
// GET ALL TASKS
// ==============================

app.get('/tasks', (req, res) => {
    db.query(
        'SELECT * FROM tasks ORDER BY id DESC',
        (err, results) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            res.json(results);
        }
    );
});

// ==============================
// CREATE TASK
// ==============================

app.post('/tasks', (req, res) => {
    const {
        title,
        description,
        priority,
        status,
        due_date
    } = req.body;

    if (!title || !title.trim()) {
        return res.status(400).json({ error: 'Task title is required' });
    }

    const sql = `
        INSERT INTO tasks
        (title, description, priority, status, due_date)
        VALUES (?, ?, ?, ?, ?)
    `;

    db.query(
        sql,
        [
            title.trim(),
            description || '',
            priority || 'Medium',
            status || 'To Do',
            due_date || null
        ],
        (err, result) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            recordActivity(
                result.insertId,
                title,
                'created',
                `Task created with ${status || 'To Do'} status`
            );

            res.status(201).json({
                message: 'Task created successfully!',
                id: result.insertId
            });
        }
    );
});

// ==============================
// UPDATE TASK
// ==============================

app.put('/tasks/:id', (req, res) => {
    const taskId = req.params.id;

    const {
        title,
        description,
        priority,
        status,
        due_date
    } = req.body;

    db.query(
        'SELECT * FROM tasks WHERE id = ?',
        [taskId],
        (err, results) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (results.length === 0) {
                return res.status(404).json({ error: 'Task not found' });
            }

            const oldTask = results[0];

            const sql = `
                UPDATE tasks
                SET title = ?,
                    description = ?,
                    priority = ?,
                    status = ?,
                    due_date = ?
                WHERE id = ?
            `;

            db.query(
                sql,
                [
                    title,
                    description || '',
                    priority || 'Medium',
                    status || 'To Do',
                    due_date || null,
                    taskId
                ],
                (updateErr) => {
                    if (updateErr) {
                        return res.status(500).json({
                            error: updateErr.message
                        });
                    }

                    let action = 'updated';
                    let details = 'Task details updated';

                    if (oldTask.status !== status) {
                        if (status === 'Completed') {
                            action = 'completed';
                            details = 'Task marked as completed';
                        } else {
                            action = 'moved';
                            details = `Status changed from ${oldTask.status} to ${status}`;
                        }
                    }

                    recordActivity(taskId, title, action, details);

                    res.json({
                        message: 'Task updated successfully!'
                    });
                }
            );
        }
    );
});

// ==============================
// DELETE TASK
// ==============================

app.delete('/tasks/:id', (req, res) => {
    const taskId = req.params.id;

    db.query(
        'SELECT * FROM tasks WHERE id = ?',
        [taskId],
        (err, results) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (results.length === 0) {
                return res.status(404).json({ error: 'Task not found' });
            }

            const taskTitle = results[0].title;

            db.query(
                'SELECT stored_name FROM task_attachments WHERE task_id = ?',
                [taskId],
                (attachmentErr, attachments) => {
                    if (attachmentErr) {
                        return res.status(500).json({
                            error: attachmentErr.message
                        });
                    }

                    db.query(
                        'DELETE FROM tasks WHERE id = ?',
                        [taskId],
                        (deleteErr) => {
                            if (deleteErr) {
                                return res.status(500).json({
                                    error: deleteErr.message
                                });
                            }

                            attachments.forEach(file => {
                                removeStoredFile(file.stored_name);
                            });

                            recordActivity(
                                taskId,
                                taskTitle,
                                'deleted',
                                'Task deleted'
                            );

                            res.json({
                                message: 'Task deleted successfully!'
                            });
                        }
                    );
                }
            );
        }
    );
});

// ==============================
// GET ACTIVITY HISTORY
// ==============================

app.get('/activities', (req, res) => {
    const sql = `
        SELECT * FROM activity_logs
        ORDER BY created_at DESC, id DESC
        LIMIT 100
    `;

    db.query(sql, (err, results) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }

        res.json(results);
    });
});

// ==============================
// ADD ACTIVITY
// ==============================

app.post('/activities', (req, res) => {
    const { task_title, action, details, task_id } = req.body;

    if (!task_title || !action) {
        return res.status(400).json({
            error: 'Task title and action are required'
        });
    }

    db.query(
        `INSERT INTO activity_logs
        (task_id, task_title, action, details)
        VALUES (?, ?, ?, ?)`,
        [task_id || null, task_title, action, details || ''],
        (err, result) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            res.status(201).json({
                message: 'Activity added successfully!',
                id: result.insertId
            });
        }
    );
});

// ==============================
// CLEAR ACTIVITY HISTORY
// ==============================

app.delete('/activities', (req, res) => {
    db.query('DELETE FROM activity_logs', (err) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }

        res.json({
            message: 'Activity history cleared successfully!'
        });
    });
});

// ==============================
// TASK SUBTASKS & CHECKLISTS
// ==============================

// GET SUBTASKS

app.get('/tasks/:id/subtasks', (req, res) => {
    const taskId = req.params.id;

    db.query(
        'SELECT id FROM tasks WHERE id = ?',
        [taskId],
        (err, tasks) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (tasks.length === 0) {
                return res.status(404).json({ error: 'Task not found' });
            }

            db.query(
                `SELECT * FROM subtasks
                 WHERE task_id = ?
                 ORDER BY id ASC`,
                [taskId],
                (subtaskErr, results) => {
                    if (subtaskErr) {
                        return res.status(500).json({
                            error: subtaskErr.message
                        });
                    }

                    res.json(results);
                }
            );
        }
    );
});

// ADD SUBTASK

app.post('/tasks/:id/subtasks', (req, res) => {
    const taskId = req.params.id;
    const { title } = req.body;

    if (!title || !title.trim()) {
        return res.status(400).json({
            error: 'Subtask title is required'
        });
    }

    db.query(
        'SELECT * FROM tasks WHERE id = ?',
        [taskId],
        (err, tasks) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (tasks.length === 0) {
                return res.status(404).json({ error: 'Task not found' });
            }

            const task = tasks[0];

            db.query(
                `INSERT INTO subtasks (task_id, title)
                 VALUES (?, ?)`,
                [taskId, title.trim()],
                (insertErr, result) => {
                    if (insertErr) {
                        return res.status(500).json({
                            error: insertErr.message
                        });
                    }

                    recordActivity(
                        taskId,
                        task.title,
                        'subtask added',
                        `Checklist item added: ${title.trim()}`
                    );

                    res.status(201).json({
                        message: 'Subtask added successfully!',
                        id: result.insertId
                    });
                }
            );
        }
    );
});

// UPDATE SUBTASK

app.put('/subtasks/:id', (req, res) => {
    const subtaskId = req.params.id;
    const { title, is_completed } = req.body;

    db.query(
        `SELECT subtasks.*, tasks.title AS task_title
         FROM subtasks
         JOIN tasks ON subtasks.task_id = tasks.id
         WHERE subtasks.id = ?`,
        [subtaskId],
        (err, results) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (results.length === 0) {
                return res.status(404).json({
                    error: 'Subtask not found'
                });
            }

            const oldSubtask = results[0];

            const updatedTitle =
                title !== undefined ? title.trim() : oldSubtask.title;

            if (!updatedTitle) {
                return res.status(400).json({
                    error: 'Subtask title cannot be empty'
                });
            }

            let completed = oldSubtask.is_completed;

            if (is_completed !== undefined) {
                completed =
                    is_completed === true ||
                    is_completed === 1 ||
                    is_completed === '1' ||
                    is_completed === 'true';
            }

            db.query(
                `UPDATE subtasks
                 SET title = ?, is_completed = ?
                 WHERE id = ?`,
                [updatedTitle, completed, subtaskId],
                (updateErr) => {
                    if (updateErr) {
                        return res.status(500).json({
                            error: updateErr.message
                        });
                    }

                    const action = completed
                        ? 'subtask completed'
                        : 'subtask updated';

                    const details = completed
                        ? `Checklist item completed: ${updatedTitle}`
                        : `Checklist item updated: ${updatedTitle}`;

                    recordActivity(
                        oldSubtask.task_id,
                        oldSubtask.task_title,
                        action,
                        details
                    );

                    res.json({
                        message: 'Subtask updated successfully!'
                    });
                }
            );
        }
    );
});

// DELETE SUBTASK

app.delete('/subtasks/:id', (req, res) => {
    const subtaskId = req.params.id;

    db.query(
        `SELECT subtasks.*, tasks.title AS task_title
         FROM subtasks
         JOIN tasks ON subtasks.task_id = tasks.id
         WHERE subtasks.id = ?`,
        [subtaskId],
        (err, results) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (results.length === 0) {
                return res.status(404).json({
                    error: 'Subtask not found'
                });
            }

            const subtask = results[0];

            db.query(
                'DELETE FROM subtasks WHERE id = ?',
                [subtaskId],
                (deleteErr) => {
                    if (deleteErr) {
                        return res.status(500).json({
                            error: deleteErr.message
                        });
                    }

                    recordActivity(
                        subtask.task_id,
                        subtask.task_title,
                        'subtask deleted',
                        `Checklist item deleted: ${subtask.title}`
                    );

                    res.json({
                        message: 'Subtask deleted successfully!'
                    });
                }
            );
        }
    );
});

// ==============================
// TASK COMMENTS
// ==============================

// GET COMMENTS

app.get('/tasks/:id/comments', (req, res) => {
    const taskId = req.params.id;

    db.query(
        `SELECT * FROM task_comments
         WHERE task_id = ?
         ORDER BY created_at DESC, id DESC`,
        [taskId],
        (err, results) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            res.json(results);
        }
    );
});

// ADD COMMENT

app.post('/tasks/:id/comments', (req, res) => {
    const taskId = req.params.id;
    const { comment } = req.body;

    if (!comment || !comment.trim()) {
        return res.status(400).json({
            error: 'Comment cannot be empty'
        });
    }

    db.query(
        'SELECT id FROM tasks WHERE id = ?',
        [taskId],
        (err, results) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (results.length === 0) {
                return res.status(404).json({
                    error: 'Task not found'
                });
            }

            db.query(
                `INSERT INTO task_comments (task_id, comment)
                 VALUES (?, ?)`,
                [taskId, comment.trim()],
                (insertErr, result) => {
                    if (insertErr) {
                        return res.status(500).json({
                            error: insertErr.message
                        });
                    }

                    res.status(201).json({
                        message: 'Comment added successfully!',
                        id: result.insertId
                    });
                }
            );
        }
    );
});

// DELETE COMMENT

app.delete('/comments/:id', (req, res) => {
    const commentId = req.params.id;

    db.query(
        'DELETE FROM task_comments WHERE id = ?',
        [commentId],
        (err, result) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (result.affectedRows === 0) {
                return res.status(404).json({
                    error: 'Comment not found'
                });
            }

            res.json({
                message: 'Comment deleted successfully!'
            });
        }
    );
});

// ==============================
// FILE ATTACHMENTS
// ==============================

// GET ATTACHMENTS FOR A TASK

app.get('/tasks/:id/attachments', (req, res) => {
    const taskId = req.params.id;

    db.query(
        `SELECT id FROM tasks WHERE id = ?`,
        [taskId],
        (err, tasks) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (tasks.length === 0) {
                return res.status(404).json({ error: 'Task not found' });
            }

            db.query(
                `SELECT id, task_id, original_name, file_type,
                        file_size, created_at
                 FROM task_attachments
                 WHERE task_id = ?
                 ORDER BY created_at DESC`,
                [taskId],
                (attachmentErr, results) => {
                    if (attachmentErr) {
                        return res.status(500).json({
                            error: attachmentErr.message
                        });
                    }

                    res.json(results);
                }
            );
        }
    );
});

// UPLOAD ATTACHMENT

app.post(
    '/tasks/:id/attachments',
    upload.single('file'),
    (req, res) => {
        const taskId = req.params.id;

        if (!req.file) {
            return res.status(400).json({
                error: 'Please select a file to upload'
            });
        }

        db.query(
            'SELECT id, title FROM tasks WHERE id = ?',
            [taskId],
            (err, tasks) => {
                if (err) {
                    removeStoredFile(req.file.filename);

                    return res.status(500).json({
                        error: err.message
                    });
                }

                if (tasks.length === 0) {
                    removeStoredFile(req.file.filename);

                    return res.status(404).json({
                        error: 'Task not found'
                    });
                }

                const task = tasks[0];

                db.query(
                    `INSERT INTO task_attachments
                    (task_id, original_name, stored_name, file_type, file_size)
                    VALUES (?, ?, ?, ?, ?)`,
                    [
                        taskId,
                        path.basename(req.file.originalname),
                        req.file.filename,
                        req.file.mimetype,
                        req.file.size
                    ],
                    (insertErr, result) => {
                        if (insertErr) {
                            removeStoredFile(req.file.filename);

                            return res.status(500).json({
                                error: insertErr.message
                            });
                        }

                        recordActivity(
                            taskId,
                            task.title,
                            'file uploaded',
                            `File attached: ${path.basename(req.file.originalname)}`
                        );

                        res.status(201).json({
                            message: 'File uploaded successfully!',
                            id: result.insertId
                        });
                    }
                );
            }
        );
    }
);

// VIEW ATTACHMENT

app.get('/attachments/:id/view', (req, res) => {
    db.query(
        'SELECT * FROM task_attachments WHERE id = ?',
        [req.params.id],
        (err, results) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (results.length === 0) {
                return res.status(404).json({
                    error: 'Attachment not found'
                });
            }

            const attachment = results[0];
            const filePath = path.join(
                uploadDir,
                path.basename(attachment.stored_name)
            );

            res.type(attachment.file_type);
            res.sendFile(filePath, (sendErr) => {
                if (sendErr && !res.headersSent) {
                    res.status(404).json({
                        error: 'File could not be found'
                    });
                }
            });
        }
    );
});

// DOWNLOAD ATTACHMENT

app.get('/attachments/:id/download', (req, res) => {
    db.query(
        'SELECT * FROM task_attachments WHERE id = ?',
        [req.params.id],
        (err, results) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (results.length === 0) {
                return res.status(404).json({
                    error: 'Attachment not found'
                });
            }

            const attachment = results[0];

            const filePath = path.join(
                uploadDir,
                path.basename(attachment.stored_name)
            );

            res.download(filePath, attachment.original_name, (downloadErr) => {
                if (downloadErr && !res.headersSent) {
                    res.status(404).json({
                        error: 'File could not be downloaded'
                    });
                }
            });
        }
    );
});

// DELETE ATTACHMENT

app.delete('/attachments/:id', (req, res) => {
    db.query(
        `SELECT task_attachments.*,
                tasks.title AS task_title
         FROM task_attachments
         JOIN tasks ON task_attachments.task_id = tasks.id
         WHERE task_attachments.id = ?`,
        [req.params.id],
        (err, results) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (results.length === 0) {
                return res.status(404).json({
                    error: 'Attachment not found'
                });
            }

            const attachment = results[0];

            db.query(
                'DELETE FROM task_attachments WHERE id = ?',
                [req.params.id],
                (deleteErr) => {
                    if (deleteErr) {
                        return res.status(500).json({
                            error: deleteErr.message
                        });
                    }

                    removeStoredFile(attachment.stored_name);

                    recordActivity(
                        attachment.task_id,
                        attachment.task_title,
                        'file deleted',
                        `Attachment deleted: ${attachment.original_name}`
                    );

                    res.json({
                        message: 'Attachment deleted successfully!'
                    });
                }
            );
        }
    );
});

// ==============================
// ERROR HANDLING
// ==============================

app.use((err, req, res, next) => {
    console.error('Server error:', err.message);

    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                error: 'File size cannot exceed 10 MB'
            });
        }

        return res.status(400).json({
            error: err.message
        });
    }

    if (err) {
        return res.status(400).json({
            error: err.message
        });
    }

    next();
});

// ==============================
// START SERVER
// ==============================

app.listen(PORT, () => {
    console.log(`TaskFlow server running on port ${PORT}`);
});
