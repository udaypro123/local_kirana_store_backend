const controllerError = (res, error) => {
  let statusCode = error.statusCode || error.status || 500;
  let message = error.message;

  if (error.name === 'CastError') {
    statusCode = 404;
    message = 'Resource not found';
  } else if (error.code === 11000 || error.name === 'ValidationError') {
    statusCode = 400;
    message = error.code === 11000 ? 'A duplicate value already exists.' : 'Request validation failed';
  }

  if (statusCode >= 500) {
    console.error('Controller request failed:', error);
    if (process.env.NODE_ENV === 'production') message = 'Internal server error';
  }

  return res.status(statusCode).json({
    success: false,
    message: message || 'Request failed'
  });
};

export default controllerError;
