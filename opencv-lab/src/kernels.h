#pragma once
#include <algorithm>
#include <cmath>
#include <vector>
#include <stdexcept>
#include <opencv2/core.hpp>
#include <opencv2/imgproc.hpp>
#include <opencv2/features2d.hpp>

namespace kernels {

inline cv::Mat identity(const cv::Mat &src, const std::vector<int> &) {
    cv::Mat dst;
    dst = src.clone();
    return dst;
}

inline cv::Mat grayscale(const cv::Mat &src, const std::vector<int> &) {
    cv::Mat dst;
    cv::cvtColor(src, dst, cv::COLOR_BGR2GRAY);
    return dst;
}

inline cv::Mat invert(const cv::Mat &src, const std::vector<int> &) {
    cv::Mat dst;
    cv::bitwise_not(src, dst);
    return dst;
}

inline cv::Mat adjust(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    src.convertTo(dst, -1, p[0] / 100.0, p[1]);
    return dst;
}

inline cv::Mat gamma(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat lut(1, 256, CV_8UC1);
    for (int i = 0; i < 256; ++i)
        lut.at<uchar>(0, i) = cv::saturate_cast<uchar>(255 * std::pow(i / 255.0, p[0] / 100.0));
    cv::LUT(src, lut, dst);
    return dst;
}

inline cv::Mat equalize(const cv::Mat &src, const std::vector<int> &) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    cv::equalizeHist(gray, dst);
    return dst;
}

inline cv::Mat clahe(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat lab;
    cv::cvtColor(src, lab, cv::COLOR_BGR2Lab);
    std::vector<cv::Mat> channels;
    cv::split(lab, channels);
    auto method = cv::createCLAHE(p[0] / 10.0, cv::Size(p[1], p[1]));
    method->apply(channels[0], channels[0]);
    cv::merge(channels, lab);
    cv::cvtColor(lab, dst, cv::COLOR_Lab2BGR);
    return dst;
}

inline cv::Mat channel(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    const int space[] = {cv::COLOR_BGR2RGB, cv::COLOR_BGR2HSV, cv::COLOR_BGR2Lab, cv::COLOR_BGR2YCrCb};
    cv::Mat converted;
    cv::cvtColor(src, converted, space[p[0]]);
    cv::extractChannel(converted, dst, p[1]);
    return dst;
}

inline cv::Mat hsvRange(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat hsv;
    cv::cvtColor(src, hsv, cv::COLOR_BGR2HSV);
    if (p[0] <= p[1]) {
        cv::inRange(hsv, cv::Scalar(p[0], p[2], p[3]), cv::Scalar(p[1], 255, 255), dst);
    } else {
        cv::Mat a, b;
        cv::inRange(hsv, cv::Scalar(p[0], p[2], p[3]), cv::Scalar(179, 255, 255), a);
        cv::inRange(hsv, cv::Scalar(0, p[2], p[3]), cv::Scalar(p[1], 255, 255), b);
        cv::bitwise_or(a, b, dst);
    }
    return dst;
}

inline cv::Mat boxFilter(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    const int k = 2 * p[0] + 1;
    cv::blur(src, dst, cv::Size(k, k));
    return dst;
}

inline cv::Mat gaussian(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    const int k = 2 * p[0] + 1;
    cv::GaussianBlur(src, dst, cv::Size(k, k), p[1] / 10.0);
    return dst;
}

inline cv::Mat median(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::medianBlur(src, dst, 2 * p[0] + 1);
    return dst;
}

inline cv::Mat bilateral(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::bilateralFilter(src, dst, p[0], p[1], p[2]);
    return dst;
}

inline cv::Mat unsharp(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat soft;
    cv::GaussianBlur(src, soft, cv::Size(), p[1] / 10.0);
    const double amount = p[0] / 100.0;
    cv::addWeighted(src, 1.0 + amount, soft, -amount, 0, dst);
    return dst;
}

inline cv::Mat binary(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    cv::threshold(gray, dst, p[0], 255, p[1] ? cv::THRESH_BINARY_INV : cv::THRESH_BINARY);
    return dst;
}

inline cv::Mat otsu(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    cv::threshold(gray, dst, 0, 255, cv::THRESH_OTSU | (p[0] ? cv::THRESH_BINARY_INV : cv::THRESH_BINARY));
    return dst;
}

inline cv::Mat adaptive(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    cv::adaptiveThreshold(gray, dst, 255,
        p[2] ? cv::ADAPTIVE_THRESH_GAUSSIAN_C : cv::ADAPTIVE_THRESH_MEAN_C,
        p[3] ? cv::THRESH_BINARY_INV : cv::THRESH_BINARY, 2 * p[0] + 1, p[1]);
    return dst;
}

inline cv::Mat canny(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    const int k = p[2] * 2 + 1;
    cv::GaussianBlur(gray, gray, cv::Size(k, k), 0);
    cv::Canny(gray, dst, p[0], p[1], 3, p[3] != 0);
    return dst;
}

inline cv::Mat sobel(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    cv::Mat gx, gy, ax, ay;
    cv::Sobel(gray, gx, CV_32F, 1, 0);
    cv::Sobel(gray, gy, CV_32F, 0, 1);
    cv::convertScaleAbs(gx, ax, p[1] / 100.0);
    cv::convertScaleAbs(gy, ay, p[1] / 100.0);
    if (p[0] == 2) cv::addWeighted(ax, 0.5, ay, 0.5, 0, dst);
    else dst = p[0] == 0 ? ax : ay;
    return dst;
}

inline cv::Mat scharr(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    cv::Mat gx, gy, ax, ay;
    cv::Scharr(gray, gx, CV_32F, 1, 0);
    cv::Scharr(gray, gy, CV_32F, 0, 1);
    cv::convertScaleAbs(gx, ax, p[1] / 100.0);
    cv::convertScaleAbs(gy, ay, p[1] / 100.0);
    if (p[0] == 2) cv::addWeighted(ax, 0.5, ay, 0.5, 0, dst);
    else dst = p[0] == 0 ? ax : ay;
    return dst;
}

inline cv::Mat laplacian(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    cv::Mat derivative;
    cv::Laplacian(gray, derivative, CV_32F, 2 * p[0] + 1);
    cv::convertScaleAbs(derivative, dst, p[1] / 100.0);
    return dst;
}

inline cv::Mat morph_erode(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    const int shapes[] = {cv::MORPH_RECT, cv::MORPH_ELLIPSE, cv::MORPH_CROSS};
    const int k = 2 * p[0] + 1;
    auto kernel = cv::getStructuringElement(shapes[p[2]], cv::Size(k, k));
    cv::morphologyEx(gray, dst, cv::MORPH_ERODE, kernel, cv::Point(-1, -1), p[1]);
    return dst;
}

inline cv::Mat morph_dilate(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    const int shapes[] = {cv::MORPH_RECT, cv::MORPH_ELLIPSE, cv::MORPH_CROSS};
    const int k = 2 * p[0] + 1;
    auto kernel = cv::getStructuringElement(shapes[p[2]], cv::Size(k, k));
    cv::morphologyEx(gray, dst, cv::MORPH_DILATE, kernel, cv::Point(-1, -1), p[1]);
    return dst;
}

inline cv::Mat morph_open(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    const int shapes[] = {cv::MORPH_RECT, cv::MORPH_ELLIPSE, cv::MORPH_CROSS};
    const int k = 2 * p[0] + 1;
    auto kernel = cv::getStructuringElement(shapes[p[2]], cv::Size(k, k));
    cv::morphologyEx(gray, dst, cv::MORPH_OPEN, kernel, cv::Point(-1, -1), p[1]);
    return dst;
}

inline cv::Mat morph_close(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    const int shapes[] = {cv::MORPH_RECT, cv::MORPH_ELLIPSE, cv::MORPH_CROSS};
    const int k = 2 * p[0] + 1;
    auto kernel = cv::getStructuringElement(shapes[p[2]], cv::Size(k, k));
    cv::morphologyEx(gray, dst, cv::MORPH_CLOSE, kernel, cv::Point(-1, -1), p[1]);
    return dst;
}

inline cv::Mat morph_gradient(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    const int shapes[] = {cv::MORPH_RECT, cv::MORPH_ELLIPSE, cv::MORPH_CROSS};
    const int k = 2 * p[0] + 1;
    auto kernel = cv::getStructuringElement(shapes[p[2]], cv::Size(k, k));
    cv::morphologyEx(gray, dst, cv::MORPH_GRADIENT, kernel, cv::Point(-1, -1), p[1]);
    return dst;
}

inline cv::Mat morph_tophat(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    const int shapes[] = {cv::MORPH_RECT, cv::MORPH_ELLIPSE, cv::MORPH_CROSS};
    const int k = 2 * p[0] + 1;
    auto kernel = cv::getStructuringElement(shapes[p[2]], cv::Size(k, k));
    cv::morphologyEx(gray, dst, cv::MORPH_TOPHAT, kernel, cv::Point(-1, -1), p[1]);
    return dst;
}

inline cv::Mat morph_blackhat(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    const int shapes[] = {cv::MORPH_RECT, cv::MORPH_ELLIPSE, cv::MORPH_CROSS};
    const int k = 2 * p[0] + 1;
    auto kernel = cv::getStructuringElement(shapes[p[2]], cv::Size(k, k));
    cv::morphologyEx(gray, dst, cv::MORPH_BLACKHAT, kernel, cv::Point(-1, -1), p[1]);
    return dst;
}

inline cv::Mat contours(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    cv::Mat mask;
    cv::threshold(gray, mask, p[0], 255, p[3] ? cv::THRESH_BINARY_INV : cv::THRESH_BINARY);
    std::vector<std::vector<cv::Point>> contours;
    cv::findContours(mask, contours, cv::RETR_LIST, cv::CHAIN_APPROX_SIMPLE);
    dst = src.clone();
    const cv::Scalar ink(25, 180, 255);
    int count = 0;
    for (int i = 0; i < int(contours.size()); ++i) {
        const double area = cv::contourArea(contours[i]);
        if (area < p[1] || area > src.total() * 0.92) continue;
        ++count;
        if (p[2] == 0) cv::drawContours(dst, contours, i, ink, 2, cv::LINE_AA);
        if (p[2] == 1) cv::rectangle(dst, cv::boundingRect(contours[i]), ink, 2);
        if (p[2] == 2) {
            cv::Point2f center;
            float radius = 0;
            cv::minEnclosingCircle(contours[i], center, radius);
            cv::circle(dst, center, cvRound(radius), ink, 2, cv::LINE_AA);
        }
    }
    cv::putText(dst, cv::format("N = %d", count), cv::Point(16, 34), cv::FONT_HERSHEY_SIMPLEX, 0.8, ink, 2, cv::LINE_AA);
    return dst;
}

inline cv::Mat corners(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    std::vector<cv::Point2f> points;
    cv::goodFeaturesToTrack(gray, points, p[0], p[1] / 100.0, p[2]);
    dst = src.clone();
    for (auto pt : points) cv::circle(dst, pt, 4, cv::Scalar(40,175,255), 2, cv::LINE_AA);
    return dst;
}

inline cv::Mat orb(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    if (gray.total() > 8000000)
        throw std::length_error("Feature detection input exceeds 8 MP.");
    std::vector<cv::KeyPoint> points;
    if (gray.cols >= 32 && gray.rows >= 32)
        cv::ORB::create(p[0])->detect(gray, points);
    cv::drawKeypoints(src, points, dst, cv::Scalar(55, 182, 255), cv::DrawMatchesFlags::DRAW_RICH_KEYPOINTS);
    return dst;
}

inline cv::Mat sift(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    if (gray.total() > 8000000)
        throw std::length_error("Feature detection input exceeds 8 MP.");
    std::vector<cv::KeyPoint> points;
    if (gray.cols >= 32 && gray.rows >= 32)
        cv::SIFT::create(p[0])->detect(gray, points);
    cv::drawKeypoints(src, points, dst, cv::Scalar(55, 182, 255), cv::DrawMatchesFlags::DRAW_RICH_KEYPOINTS);
    return dst;
}

inline cv::Mat houghLines(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    cv::Mat edges;
    cv::Canny(gray, edges, 70, 160);
    std::vector<cv::Vec4i> lines;
    cv::HoughLinesP(edges, lines, 1, CV_PI / 180, p[0], p[1], p[2]);
    dst = src.clone();
    for (const auto &v : lines)
        cv::line(dst, cv::Point(v[0],v[1]), cv::Point(v[2],v[3]), cv::Scalar(30,175,255), 2, cv::LINE_AA);
    return dst;
}

inline cv::Mat grayBand(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    cv::inRange(gray, std::min(p[0], p[1]), std::max(p[0], p[1]), dst);
    return dst;
}

inline cv::Mat shading(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray, background;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    const int side = 2 * p[0] + 1;
    cv::blur(gray, background, cv::Size(side, side));
    cv::addWeighted(gray, 1., background, -1., p[1], dst);
    return dst;
}

inline cv::Mat areaFilter(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat binary, labels;
    cv::cvtColor(src, binary, cv::COLOR_BGR2GRAY);
    cv::threshold(binary, binary, p[0], 255, cv::THRESH_BINARY);
    const int count = cv::connectedComponents(binary, labels, 8, CV_32S);
    std::vector<int> areas(count, 0);
    for (int y = 0; y < labels.rows; ++y) {
        const int *row = labels.ptr<int>(y);
        for (int x = 0; x < labels.cols; ++x) ++areas[row[x]];
    }
    dst.create(binary.size(), CV_8UC1);
    for (int y = 0; y < labels.rows; ++y) {
        const int *row = labels.ptr<int>(y);
        auto *output = dst.ptr<unsigned char>(y);
        for (int x = 0; x < labels.cols; ++x) {
            const int area = areas[row[x]];
            output[x] = row[x] && area >= p[1] && (!p[2] || area <= p[2]) ? 255 : 0;
        }
    }
    return dst;
}

inline cv::Mat fillHoles(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat binary, outside;
    cv::cvtColor(src, binary, cv::COLOR_BGR2GRAY);
    cv::threshold(binary, binary, p[0], 255, cv::THRESH_BINARY);
    cv::copyMakeBorder(binary, outside, 1, 1, 1, 1, cv::BORDER_CONSTANT, cv::Scalar(0));
    cv::floodFill(outside, cv::Point(0, 0), cv::Scalar(255));
    cv::Mat holes = outside(cv::Rect(1, 1, src.cols, src.rows));
    cv::bitwise_not(holes, dst);
    if (p[1] == 0) cv::bitwise_or(dst, binary, dst);
    return dst;
}

inline cv::Mat distanceMap(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::Mat gray, binary, dist;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    cv::threshold(gray, gray, p[0], 255, cv::THRESH_BINARY);
    cv::copyMakeBorder(gray, binary, 1, 1, 1, 1, cv::BORDER_CONSTANT, cv::Scalar(0));
    cv::distanceTransform(binary, dist, cv::DIST_L2, 5);
    cv::Mat inner = dist(cv::Rect(1, 1, src.cols, src.rows));
    double peak = 0.;
    cv::minMaxLoc(inner, nullptr, &peak);
    double scale = p[1] > 0 ? p[1] : std::max(1., peak);
    inner.convertTo(dst, CV_8U, 255. / scale);
    return dst;
}

inline cv::Mat houghCircles(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    if (src.total() > 4000000 || std::max(src.cols, src.rows) > 10000)
        throw std::length_error("Circle detection exceeds 4 MP or 10000 pixels per side.");
    cv::Mat gray;
    cv::cvtColor(src, gray, cv::COLOR_BGR2GRAY);
    cv::GaussianBlur(gray, gray, cv::Size(5, 5), 1.25);
    const int low = std::min(p[0], p[1]), high = std::max(p[0], p[1]);
    std::vector<cv::Vec3f> circles;
    cv::HoughCircles(gray, circles, cv::HOUGH_GRADIENT, 1.5, p[2], 120., p[3], low, std::max(low + 1, high));
    dst = src.clone();
    for (const auto &circle : circles) {
        int radius = cvRound(circle[2]);
        if (radius < low || radius > high) continue;
        const cv::Point center(cvRound(circle[0]), cvRound(circle[1]));
        cv::circle(dst, center, radius, cv::Scalar(25, 186, 255), 2, cv::LINE_AA);
        cv::drawMarker(dst, center, cv::Scalar(25, 186, 255), cv::MARKER_CROSS, 12, 2);
    }
    return dst;
}

inline cv::Mat rotate(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    const auto matrix = cv::getRotationMatrix2D(cv::Point2f(src.cols / 2.f, src.rows / 2.f), p[0], p[1] / 100.0);
    cv::warpAffine(src, dst, matrix, src.size());
    return dst;
}

inline cv::Mat flip(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    cv::flip(src, dst, 1 - p[0]);
    return dst;
}

inline cv::Mat resize(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    const int methods[] = {cv::INTER_NEAREST, cv::INTER_LINEAR, cv::INTER_AREA, cv::INTER_CUBIC};
    const int w = std::max(1, cvRound(src.cols * p[0] / 100.0));
    const int h = std::max(1, cvRound(src.rows * p[0] / 100.0));
    if (double(w) * h > 24000000 || w > 100000 || h > 100000)
        throw std::length_error("Result exceeds 24 MP or 100000 pixels per side.");
    cv::resize(src, dst, cv::Size(w, h), 0, 0, methods[p[1]]);
    return dst;
}

inline cv::Mat perspective(const cv::Mat &src, const std::vector<int> &p) {
    cv::Mat dst;
    const float w = float(src.cols), h = float(src.rows);
    const float a = w * p[0] / 100.f, b = w * p[1] / 100.f;
    const cv::Point2f from[] = {{0,0},{w,0},{w,h},{0,h}};
    const cv::Point2f to[] = {{a,0},{w-a,0},{w-b,h},{b,h}};
    cv::warpPerspective(src, dst, cv::getPerspectiveTransform(from, to), src.size());
    return dst;
}
}
