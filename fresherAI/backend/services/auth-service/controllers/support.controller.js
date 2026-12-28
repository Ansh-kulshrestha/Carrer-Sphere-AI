import mongoose from "mongoose";
import redis from "../../../shared/redis/redis.js";
import Announcement from "../model/announcement.model.js";
import SupportTicket from "../model/supportTicket.model.js";
import User from "../model/user.model.js";

const getSessionUser = async (req, res) => {
  const sessionId = req.cookies?.session;
  if (!sessionId) {
    res.status(401).json({ success: false, message: "Sign in to continue" });
    return null;
  }
  const session = await redis.get(`session:${sessionId}`);
  if (!session) {
    res.status(401).json({ success: false, message: "Session expired" });
    return null;
  }
  const sessionData = JSON.parse(session);
  if (!mongoose.isValidObjectId(sessionData.userId)) {
    res.status(401).json({ success: false, message: "Invalid user session" });
    return null;
  }
  const user = await User.findById(sessionData.userId).select("_id accountStatus").lean();
  if (!user || user.accountStatus === "suspended") {
    res.status(403).json({ success: false, message: "This account cannot submit support requests" });
    return null;
  }
  return user;
};

export const createSupportTicket = async (req, res) => {
  try {
    const user = await getSessionUser(req, res);
    if (!user) return;
    const { subject, message, category = "support" } = req.body ?? {};
    if (
      typeof subject !== "string" || subject.trim().length < 3 || subject.length > 120 ||
      typeof message !== "string" || message.trim().length < 5 || message.length > 5000 ||
      !["support", "feedback", "complaint"].includes(category)
    ) {
      return res.status(400).json({ success: false, message: "Provide a subject, message, and valid request category" });
    }

    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    const requestsToday = await SupportTicket.countDocuments({ userId: user._id, createdAt: { $gte: since } });
    if (requestsToday >= 10) {
      return res.status(429).json({ success: false, message: "Daily support request limit reached" });
    }

    const ticket = await SupportTicket.create({
      userId: user._id,
      subject: subject.trim(),
      message: message.trim(),
      category,
    });
    return res.status(201).json({ success: true, ticket });
  } catch (error) {
    console.error("Support request creation failed:", error);
    return res.status(500).json({ success: false, message: "Unable to submit support request" });
  }
};

export const listMySupportTickets = async (req, res) => {
  try {
    const user = await getSessionUser(req, res);
    if (!user) return;
    const tickets = await SupportTicket.find({ userId: user._id })
      .select("subject message category status adminReply repliedBy resolvedAt createdAt updatedAt")
      .sort({ createdAt: -1 }).limit(50).lean();
    return res.json({ success: true, tickets });
  } catch (error) {
    console.error("Support request history query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load support requests" });
  }
};

export const listMyAnnouncements = async (req, res) => {
  try {
    const user = await getSessionUser(req, res);
    if (!user) return;
    const now = new Date();
    const announcements = await Announcement.find({
      published: true,
      startsAt: { $lte: now },
      $or: [{ endsAt: null }, { endsAt: { $gt: now } }],
    })
      .select("title message type startsAt endsAt createdAt")
      .sort({ startsAt: -1 }).limit(50).lean();
    return res.json({ success: true, announcements });
  } catch (error) {
    console.error("Platform announcement query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load platform announcements" });
  }
};
