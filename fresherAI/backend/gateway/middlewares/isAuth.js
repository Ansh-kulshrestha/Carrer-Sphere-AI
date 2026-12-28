import redis from "../../shared/redis/redis.js";


export const isAuth = async (
  req,
  res,
  next
) => {

  try {

    const sessionId =
      req.cookies.session;

    if (!sessionId) {

      return res
        .status(401)
        .json({
          message:
            "Unauthorized",
        });

    }

    const session =
      await redis.get(
        `session:${sessionId}`
      );

    if (!session) {

      return res
        .status(401)
        .json({
          message:
            "Session Expired",
        });

    }

    req.user =
      JSON.parse(session);

    const [uidStatus, userStatus, currentCredits] = await Promise.all([
      req.user.firebaseUid
        ? redis.get(`account-status:${req.user.firebaseUid}`)
        : null,
      req.user.userId
        ? redis.get(`account-status:user:${req.user.userId}`)
        : null,
      req.user.userId
        ? redis.get(`user-credits:${req.user.userId}`)
        : null,
    ]);

    if (uidStatus === "suspended" || userStatus === "suspended") {
      await redis.del(`session:${sessionId}`);
      return res.status(403).json({ message: "This account is suspended" });
    }

    const maintenanceState = await redis.get("platform:maintenance");
    if (maintenanceState) {
      const maintenance = JSON.parse(maintenanceState);
      const isCurrentUserEndpoint = req.originalUrl === "/api/me" || req.originalUrl.startsWith("/api/me?");
      if (maintenance.enabled && !isCurrentUserEndpoint) {
        return res.status(503).json({
          message: maintenance.message || "The platform is temporarily under maintenance",
        });
      }
    }

    if (currentCredits !== null) {
      const parsedCredits = Number(currentCredits);
      if (!Number.isSafeInteger(parsedCredits) || parsedCredits < 0) {
        return res.status(500).json({ message: "User credit balance cache is invalid" });
      }
      req.user.interviewCoin = parsedCredits;
    }

    next();

  } catch (error) {

    return res
      .status(500)
      .json({
        message:
          error.message,
      });

  }

};