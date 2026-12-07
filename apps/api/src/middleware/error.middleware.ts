import type { NextFunction, Request, Response } from 'express';

export const errorHandler = (
    err: Error,
    _req: Request,
    res: Response,
    _next: NextFunction,
) => {
    console.error(err);
    if (
        typeof err === "object" &&
        err !== null &&
        "type" in err &&
        err.type === "entity.too.large"
    ) {
        res.status(413).json({
            success: false,
            message: "Request body is larger than the allowed limit.",
        });
        return;
    }

    res.status(500).json({
        success: false,
        message: "Internal Server Error",
    })
}
